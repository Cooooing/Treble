import type { App } from "vue";
import { createI18n } from "vue-i18n";
import { messages, type AppLocale } from "./locale";

const localeStorageKey = "bass:admin:locale";

export const i18n = createI18n({
  legacy: false,
  locale: getLocale(),
  fallbackLocale: "en-US",
  messages,
});

/** Register the application-wide internationalization instance. */
export function setupI18n(app: App) {
  app.use(i18n);
}

export const $t = i18n.global.t as typeof i18n.global.t;

/** Apply the selected locale and retain it across browser sessions. */
export function setLocale(locale: AppLocale) {
  i18n.global.locale.value = locale;
  localStorage.setItem(localeStorageKey, locale);
  document.documentElement.lang = locale;
}

/** Read the saved locale, defaulting to Simplified Chinese. */
export function getLocale(): AppLocale {
  const locale = localStorage.getItem(localeStorageKey);
  return locale === "en-US" ? locale : "zh-CN";
}

export type { AppLocale };
