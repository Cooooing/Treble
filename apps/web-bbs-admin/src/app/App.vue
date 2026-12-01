<script setup lang="ts">
import { computed } from "vue";
import { SConfigProvider } from "@vean/ui";
import ThemeSynchronizer from "./ThemeSynchronizer.vue";
import { usePreferencesStore } from "@/stores/preferences";

const preferences = usePreferencesStore();
const locale = computed(() => preferences.locale);
const theme = computed(() => ({
  mode: preferences.settings.themeMode,
  base: preferences.settings.themeBase,
  primary: preferences.settings.themePrimary,
  surfaceStyle: "layered" as const,
}));
</script>

<template>
  <SConfigProvider :locale="locale" :theme="theme">
    <ThemeSynchronizer><RouterView /></ThemeSynchronizer>
  </SConfigProvider>
</template>
