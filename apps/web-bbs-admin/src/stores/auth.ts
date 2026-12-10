import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { adminApi } from "@/services/admin-api";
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
        const [nextPrincipal, configuration] = await Promise.all([adminApi.principal(), adminApi.businessConfiguration()]);
        if (requestSynchronization !== synchronization || !tokenStore.hasState()) return false;
        principal.value = nextPrincipal;
        businessConfiguration.value = configuration;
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
      tokenStore.set(await adminApi.login(account, password));
      if (!(await synchronize())) throw new Error("无法恢复管理端登录状态。");
    } finally {
      loading.value = false;
    }
  }
  async function logout() {
    try {
      if (tokenStore.hasState()) await adminApi.logout();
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
