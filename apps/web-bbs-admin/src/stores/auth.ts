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
  async function restore() {
    if (initialized.value) return signedIn.value;
    initialized.value = true;
    if (!tokenStore.hasState()) return false;
    try {
      const [nextPrincipal, configuration] = await Promise.all([adminApi.principal(), adminApi.businessConfiguration()]);
      principal.value = nextPrincipal;
      businessConfiguration.value = configuration;
      return true;
    } catch {
      tokenStore.clear();
      return false;
    }
  }
  async function login(account: string, password: string) {
    loading.value = true;
    try {
      tokenStore.set(await adminApi.login(account, password));
      const [nextPrincipal, configuration] = await Promise.all([adminApi.principal(), adminApi.businessConfiguration()]);
      principal.value = nextPrincipal;
      businessConfiguration.value = configuration;
      initialized.value = true;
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
      tokenStore.clear();
      initialized.value = true;
    }
  }
  return { principal, businessConfiguration, loading, initialized, signedIn, restore, login, logout };
});
