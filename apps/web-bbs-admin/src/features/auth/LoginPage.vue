<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { SButton, SButtonIcon, SDropdownMenu, SInput, SPassword, toast } from "@vean/ui";
import type { MenuOptionData } from "@vean/aria/menu";
import { useI18n } from "vue-i18n";
import type { AppLocale } from "@/locales";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

const account = ref("");
const password = ref("");
const auth = useAuthStore();
const preferences = usePreferencesStore();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const canSubmit = computed(() => account.value.trim().length > 0 && password.value.length > 0);
const isDark = computed(() => preferences.settings.themeMode === "dark");
const localeItems = [
  { value: "zh-CN", label: "简体中文" },
  { value: "en-US", label: "English" },
];

async function submit() {
  try {
    await auth.login(account.value.trim(), password.value);
    await router.replace(typeof route.query.redirect === "string" ? route.query.redirect : "/");
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "登录失败。");
  }
}
function toggleTheme() {
  preferences.settings.themeMode = isDark.value ? "light" : "dark";
}
function selectLocale(item: MenuOptionData<string>) {
  preferences.setLocale(item.value as AppLocale);
}
</script>

<template>
  <main class="login-page">
    <span class="login-wave login-wave-top" aria-hidden="true"></span>
    <span class="login-wave login-wave-bottom" aria-hidden="true"></span>
    <section class="login-card">
      <header class="login-brand">
        <div class="login-mark"><Icon icon="lucide:orbit" /></div>
        <h1>Bass 管理台</h1>
        <div class="login-utilities">
          <SButtonIcon
            :icon="isDark ? 'lucide:moon' : 'lucide:sun-medium'"
            size="sm"
            variant="ghost"
            :aria-label="t('auth.toggleTheme')"
            @click="toggleTheme"
          />
          <SDropdownMenu :items="localeItems" placement="bottom-end" @select="selectLocale">
            <template #trigger>
              <SButton size="sm" variant="ghost" class="login-language" :aria-label="t('auth.changeLanguage')">
                {{ preferences.locale === "zh-CN" ? "中文" : "EN" }}
              </SButton>
            </template>
          </SDropdownMenu>
        </div>
      </header>
      <form class="login-form" @submit.prevent="submit">
        <label>{{ t("auth.account") }}<SInput v-model="account" autocomplete="username" :placeholder="t('auth.accountPlaceholder')" /></label>
        <label>{{ t("auth.password") }}<SPassword v-model="password" autocomplete="current-password" :placeholder="t('auth.passwordPlaceholder')" /></label>
        <SButton type="submit" class="login-submit" :disabled="!canSubmit" :loading="auth.loading">{{ t("auth.submit") }}</SButton>
      </form>
    </section>
  </main>
</template>
