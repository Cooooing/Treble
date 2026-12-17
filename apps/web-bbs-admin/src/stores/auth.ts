import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { adminSdk, tokenPairFromResponse } from "@/services/admin-sdk";
import { tokenStore } from "@/services/token-store";
import type { BusinessConfiguration, Principal } from "@/shared/types";

export const useAuthStore = defineStore("auth", () => {
  const principal = ref<Principal>();
  const businessConfiguration = ref<BusinessConfiguration>();
  const loading = ref(false);
  const initialized = ref(false);
  const signedIn = computed(() => Boolean(principal.value));
  let synchronization = 0;
  let pendingSynchronization: Promise<boolean> | undefined;

  tokenStore.subscribe((event) => {
    if (event === "logout") {
      synchronization += 1;
      principal.value = undefined;
      businessConfiguration.value = undefined;
      initialized.value = true;
      if (window.location.pathname !== "/login") window.location.replace("/login");
      return;
    }
    if (event === "refreshed") return;

    principal.value = undefined;
    businessConfiguration.value = undefined;
    void synchronize().then((restored) => {
      if (!restored && window.location.pathname !== "/login") window.location.replace("/login");
    });
  });

  async function synchronize() {
    const requestSynchronization = ++synchronization;
    if (!tokenStore.hasState()) return false;

    const request = (async () => {
      try {
        const [principalResponse, configurationResponse] = await Promise.all([
          adminSdk.auth.getPrincipal({ body: {} }),
          adminSdk.systemConfiguration.getBusinessConfiguration({ body: {} }),
        ]);
        if (requestSynchronization !== synchronization || !tokenStore.hasState()) return false;
        principal.value = {
          roles: (principalResponse.roles ?? []).map((role) => ({ id: Number(role.id ?? 0), name: role.name ?? "" })),
          permissions: (principalResponse.permissions ?? []).map((permission) => ({
            id: Number(permission.id ?? 0),
            type: (permission.type ?? "menu") as "root_menu" | "menu" | "button",
            parent_id: permission.parentId ? Number(permission.parentId) : undefined,
            route: permission.route ?? "",
            icon: permission.icon,
            sort: permission.sort ?? 0,
          })),
        };
        businessConfiguration.value = {
          authorization: {
            root_account_name: configurationResponse.authorization?.rootAccountName ?? "",
            root_role_name: configurationResponse.authorization?.rootRoleName ?? "",
          },
        };
        initialized.value = true;
        return true;
      } catch {
        if (requestSynchronization === synchronization) {
          principal.value = undefined;
          businessConfiguration.value = undefined;
          initialized.value = true;
        }
        return false;
      }
    })();
    pendingSynchronization = request;
    const restored = await request;
    if (requestSynchronization !== synchronization) return pendingSynchronization ?? signedIn.value;
    pendingSynchronization = undefined;
    return restored;
  }

  function hasPermission(route: string) {
    return principal.value?.permissions.some((permission) => permission.type === "button" && permission.route === route) ?? false;
  }
  async function restore() {
    if (initialized.value) return pendingSynchronization ?? signedIn.value;
    initialized.value = true;
    if (!tokenStore.hasState()) return false;
    return synchronize();
  }
  async function login(account: string, password: string) {
    loading.value = true;
    try {
      const tokens = await adminSdk.auth.login({
        loginReq: { type: "LOGIN_TYPE_PASSWORD", passwordCredential: { account, password, code: "" } },
      });
      tokenStore.set(tokenPairFromResponse(tokens));
      if (!(await synchronize())) throw new Error("无法恢复管理端登录状态。");
    } finally {
      loading.value = false;
    }
  }
  async function logout() {
    try {
      if (tokenStore.hasState()) await adminSdk.auth.logout({ body: {} });
    } finally {
      principal.value = undefined;
      businessConfiguration.value = undefined;
      synchronization += 1;
      pendingSynchronization = undefined;
      tokenStore.clear();
      initialized.value = true;
    }
  }
  return { principal, businessConfiguration, loading, initialized, signedIn, hasPermission, restore, login, logout };
});
