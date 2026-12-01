import enUS from "./langs/en-US";
import zhCN from "./langs/zh-CN";

export const messages = {
  "zh-CN": zhCN,
  "en-US": enUS,
} as const;

export type AppLocale = keyof typeof messages;
