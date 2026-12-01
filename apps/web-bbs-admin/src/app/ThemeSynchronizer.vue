<script setup lang="ts">
import { watch } from "vue";
import { useTheme } from "@vean/ui";
import { usePreferencesStore } from "@/stores/preferences";

const preferences = usePreferencesStore();
const theme = useTheme("bass-admin");

watch(
  () => [preferences.settings.themeMode, preferences.settings.themeBase, preferences.settings.themePrimary] as const,
  ([mode, base, primary]) => {
    if (theme.mode.value !== mode) theme.setMode(mode);
    if (theme.base.value !== base) theme.base.value = base;
    if (theme.primary.value !== primary) theme.primary.value = primary;
  },
  { immediate: true },
);

watch(
  () => [theme.mode.value, theme.base.value, theme.primary.value] as const,
  ([mode, base, primary]) => {
    if (preferences.settings.themeMode !== mode) preferences.settings.themeMode = mode;
    if (preferences.settings.themeBase !== base) preferences.settings.themeBase = base;
    if (preferences.settings.themePrimary !== primary) preferences.settings.themePrimary = primary;
  },
);
</script>

<template><slot /></template>
