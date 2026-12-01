import { ref, watch } from "vue";
import { defineStore } from "pinia";
import type { PaletteKey, ThemeModePreference } from "@vean/theme";
import { getLocale, setLocale as applyLocale, type AppLocale } from "@/locales";

export const pageSizeOptions = [10, 20, 50, 100] as const;
export type PageSize = (typeof pageSizeOptions)[number];

interface Preferences {
  themeMode: ThemeModePreference;
  themeBase: PaletteKey;
  themePrimary: PaletteKey;
  grayscale: boolean;
  colourWeakness: boolean;
  themeRadius: number;
  watermarkVisible: boolean;
  watermarkText: string;
  pageSize: PageSize;
}

const storageKey = "bass:admin:preferences:v2";

const defaults: Preferences = {
  themeMode: "light",
  themeBase: "slate",
  themePrimary: "indigo",
  grayscale: false,
  colourWeakness: false,
  themeRadius: 6,
  watermarkVisible: false,
  watermarkText: "Bass 管理台",
  pageSize: 10,
};

function readPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "{}") as Partial<Preferences>;
    const candidate: Preferences = {
      themeMode: stored.themeMode ?? defaults.themeMode,
      themeBase: stored.themeBase ?? defaults.themeBase,
      themePrimary: stored.themePrimary ?? defaults.themePrimary,
      grayscale: stored.grayscale ?? defaults.grayscale,
      colourWeakness: stored.colourWeakness ?? defaults.colourWeakness,
      themeRadius: stored.themeRadius ?? defaults.themeRadius,
      watermarkVisible: stored.watermarkVisible ?? defaults.watermarkVisible,
      watermarkText: stored.watermarkText ?? defaults.watermarkText,
      pageSize: pageSizeOptions.includes(stored.pageSize as PageSize)
        ? (stored.pageSize as PageSize)
        : defaults.pageSize,
    };
    if (!["auto", "light", "dark"].includes(candidate.themeMode)) candidate.themeMode = defaults.themeMode;
    if (typeof candidate.themeBase !== "string") candidate.themeBase = defaults.themeBase;
    if (typeof candidate.themePrimary !== "string") candidate.themePrimary = defaults.themePrimary;
    return candidate;
  } catch {
    return { ...defaults };
  }
}

export const usePreferencesStore = defineStore("preferences", () => {
  const settings = ref<Preferences>(readPreferences());
  const themeDrawerOpen = ref(false);
  const locale = ref<AppLocale>(getLocale());
  function reset() {
    settings.value = { ...defaults };
  }

  function setLocale(value: AppLocale) {
    locale.value = value;
  }

  function setPageSize(value: number) {
    if (pageSizeOptions.includes(value as PageSize)) {
      settings.value.pageSize = value as PageSize;
    }
  }

  watch(settings, (value) => localStorage.setItem(storageKey, JSON.stringify(value)), { deep: true });
  watch(
    settings,
    (value) => {
      document.documentElement.classList.toggle("bass-grayscale", value.grayscale);
      document.documentElement.classList.toggle("bass-colour-weakness", value.colourWeakness);
      document.documentElement.style.setProperty("--radius", `${value.themeRadius}px`);
      document.documentElement.style.setProperty("--bass-radius", `${value.themeRadius}px`);
    },
    { deep: true, immediate: true },
  );
  watch(locale, (value) => applyLocale(value), { immediate: true });
  return { settings, themeDrawerOpen, locale, reset, setLocale, setPageSize };
});
