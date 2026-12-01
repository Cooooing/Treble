<script setup lang="ts">
import { computed, ref } from "vue";
import {
  SButton,
  SDrawer,
  SInput,
  SInputNumber,
  SSelect,
  SSwitch,
  STabs,
  SThemeBaseSelect,
  SThemeModeSegment,
  SThemePrimarySelect,
  toast,
} from "@vean/ui";
import { useI18n } from "vue-i18n";
import { usePreferencesStore } from "@/stores/preferences";

const preferences = usePreferencesStore();
const { t } = useI18n();
const activeTab = ref<"appearance" | "general">("appearance");
const tabs = computed(() => [
  { value: "appearance", label: t("settings.appearance") },
  { value: "general", label: t("settings.general") },
]);
const localeOptions = [
  { value: "zh-CN", label: "简体中文" },
  { value: "en-US", label: "English" },
];
function reset() {
  preferences.reset();
  toast.success(t("settings.resetDone"));
}
async function copyConfiguration() {
  try {
    await navigator.clipboard.writeText(JSON.stringify(preferences.settings, null, 2));
    toast.success(t("settings.copyDone"));
  } catch {
    toast.error("当前环境不支持复制配置。");
  }
}
</script>

<template>
  <SDrawer
    v-model:open="preferences.themeDrawerOpen"
    side="right"
    :title="t('settings.title')"
    :show-confirm="false"
    :fixed="true"
    :swipeable="false"
    :ui="{ content: 'theme-drawer-panel p-0 overflow-hidden' }"
  >
    <div class="theme-drawer">
      <STabs
        v-model="activeTab"
        :items="tabs"
        size="sm"
        :enable-indicator="false"
        class="theme-drawer-tabs"
        :aria-label="t('settings.title')"
      />
      <div class="theme-drawer-scroll">
        <section v-show="activeTab === 'appearance'" class="theme-pane">
          <div class="theme-mode-control">
            <SThemeModeSegment :show-label="true" size="sm" />
          </div>
          <div class="setting-group">
            <label
              ><span>{{ t("settings.grayscale") }}</span
              ><SSwitch v-model="preferences.settings.grayscale"
            /></label>
            <label
              ><span>{{ t("settings.colourWeakness") }}</span
              ><SSwitch v-model="preferences.settings.colourWeakness"
            /></label>
            <label
              ><span>圆角半径</span
              ><SInputNumber v-model="preferences.settings.themeRadius" :min="0" :max="16" :step="1" size="sm"
            /></label>
          </div>
          <h2>{{ t("settings.color") }}</h2>
          <div class="setting-group">
            <label>
              <span>基础色</span>
              <SThemeBaseSelect size="sm" :simple="false" />
            </label>
            <label>
              <span>主色</span>
              <SThemePrimarySelect size="sm" :simple="false" />
            </label>
          </div>
        </section>

        <section v-show="activeTab === 'general'" class="theme-pane">
          <h2>{{ t("settings.general") }}</h2>
          <div class="setting-group">
            <label
              ><span>{{ t("settings.language") }}</span
              ><SSelect
                :model-value="preferences.locale"
                :items="localeOptions"
                size="sm"
                @update:model-value="preferences.setLocale($event === 'en-US' ? 'en-US' : 'zh-CN')"
            /></label>
            <label
              ><span>{{ t("settings.watermark") }}</span
              ><SSwitch v-model="preferences.settings.watermarkVisible"
            /></label>
            <label v-if="preferences.settings.watermarkVisible"
              ><span>{{ t("settings.watermarkText") }}</span
              ><SInput v-model="preferences.settings.watermarkText" :maxlength="32" size="sm"
            /></label>
          </div>
        </section>
      </div>
      <footer class="theme-drawer-footer">
        <SButton color="destructive" variant="outline" @click="reset">{{ t("settings.reset") }}</SButton
        ><SButton @click="copyConfiguration">{{ t("settings.copy") }}</SButton>
      </footer>
    </div>
  </SDrawer>
</template>

<style scoped>
:global([role="dialog"]:has(.theme-drawer)) {
  width: min(420px, 100vw) !important;
  max-width: 100vw !important;
}
:global([role="dialog"]:has(.theme-drawer) [data-vean-drawer-content]) {
  width: 100% !important;
  max-width: 100% !important;
}
:global(.theme-drawer-panel) {
  width: 100%;
  max-width: none;
  min-width: 0;
}
.theme-drawer {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  background: var(--bass-surface);
}
.theme-drawer-tabs {
  flex: 0 0 auto;
  margin: 0 20px 16px;
  border-bottom: 1px solid var(--bass-border);
}
.theme-drawer-tabs :deep([role="tablist"]) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}
.theme-drawer-tabs :deep([role="tab"]) {
  min-width: 0;
  padding-inline: 6px;
}
.theme-drawer-scroll {
  min-height: 0;
  flex: 1;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0 20px 24px;
  overscroll-behavior: contain;
}
.theme-pane {
  min-height: 320px;
  padding: 20px 0;
}
.theme-pane h2 {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 18px;
  color: var(--bass-text);
  font-size: 15px;
  font-weight: 650;
}
.theme-pane h2:not(:first-child) {
  margin-top: 26px;
}
.theme-pane h2::after {
  height: 1px;
  flex: 1;
  content: "";
  background: var(--bass-border);
}
.theme-mode-control {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0 0 22px;
  color: var(--bass-text-muted);
  font-size: 13px;
}
.setting-group {
  display: grid;
  gap: 12px;
}
.setting-group label {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 144px;
  align-items: center;
  gap: 18px;
  color: var(--bass-text);
  font-size: 14px;
}
.setting-group label > span {
  min-width: 0;
}
.setting-group label :deep(.s-select),
.setting-group label :deep(.s-input),
.setting-group label :deep(.s-input-number) {
  min-width: 0;
}
.theme-pane-description {
  margin: -6px 0 18px;
  color: var(--bass-text-muted);
  font-size: 13px;
  line-height: 1.65;
}
.theme-drawer-footer {
  display: flex;
  min-width: 0;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-top: 1px solid var(--bass-border);
  background: var(--bass-surface);
}
.theme-drawer-footer :deep(button) {
  min-width: 0;
}
</style>
