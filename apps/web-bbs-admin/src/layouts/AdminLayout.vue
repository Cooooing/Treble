<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  dialog,
  SAppShell,
  SAvatar,
  SButton,
  SButtonIcon,
  SCommand,
  SDialog,
  SDropdownMenu,
  SLayoutTrigger,
  SPageTabs,
  SThemeModeSwitch,
  SWatermark,
  type AppShellMenuOptionData,
} from "@vean/ui";
import type { MenuOptionData } from "@vean/aria/menu";
import { useI18n } from "vue-i18n";
import { resetAdminRoutes } from "@/router";
import { useAuthStore } from "@/stores/auth";
import { useLayoutStore } from "@/stores/layout";
import { useNavigationStore, type NavigationNode } from "@/stores/navigation";
import { useTabStore, type TabItem } from "@/stores/tabs";
import { usePreferencesStore } from "@/stores/preferences";
import { adminSdk } from "@/services/admin-sdk";
import type { AppLocale } from "@/locales";
import { adminPageByPath } from "@/router/admin-pages";

const ThemeDrawer = defineAsyncComponent(() => import("@/components/ThemeDrawer.vue"));

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const layout = useLayoutStore();
const navigation = useNavigationStore();
const tabs = useTabStore();
const preferences = usePreferencesStore();
const { t } = useI18n();
const avatarUrl = ref("");
const pageRefreshVersions = ref<Record<string, number>>({});
const refreshingPageNames = ref<string[]>([]);
const watermarkColor = ref("rgba(0, 0, 0, 0.15)");
const menuSearchOpen = ref(false);
let avatarObjectUrl = "";
const localeItems = [
  { value: "zh-CN", label: "简体中文" },
  { value: "en-US", label: "English" },
];

const initial = computed(() => auth.principal?.roles[0]?.name.slice(0, 1).toUpperCase() || "A");
const shellItems = computed(() => navigation.menuTree.map(toShellItem));
const menuSearchItems = computed(() => navigation.items.map((item) => ({
  value: item.path,
  label: item.title,
  description: item.path,
  icon: item.icon,
})));
const cachedPageNames = computed(() =>
  tabs.items
    .map((item) => adminPageByPath.get(item.value)?.componentName)
    .filter((name): name is string => Boolean(name)),
);
const layoutProps = {
  headerHeight: 56,
  tabVisible: true,
  tabHeight: 44,
  fixedTop: true,
  fixedFooter: false,
  footerVisible: false,
  sidebarWidth: 224,
  collapsedSidebarWidth: 56,
  scrollBehavior: "content" as const,
  scrollId: "bass-admin-content",
};
const shellUi = {
  root: "console-app-shell",
  layoutContent: "console-layout-content",
  layoutHeader: "console-layout-header",
  layoutTab: "console-layout-tab",
  sidebar: "console-layout-sidebar",
};

function toShellItem(node: NavigationNode): AppShellMenuOptionData {
  return {
    value: node.path || node.key,
    label: node.title,
    icon: node.icon,
    children: node.children.map(toShellItem),
  };
}

onMounted(() => {
  syncWatermarkColor();
  void loadAvatar();
  window.addEventListener("keydown", onGlobalKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onGlobalKeydown);
  if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl);
});

watch(
  [() => route.path, () => navigation.items],
  ([path]) => {
    navigation.syncActiveMenus(path);
    tabs.setActive(path);
    layout.mobileOpen = false;
  },
  { immediate: true },
);

watch(
  [() => preferences.locale, () => navigation.nodeForPath(route.path)?.title],
  ([locale, title]) => {
    document.title = `${title || t("app.title")} · ${t("app.title")}`;
    document.documentElement.lang = locale;
  },
  { immediate: true },
);

watch(
  () => [preferences.settings.themeMode, preferences.settings.themeBase, preferences.settings.themePrimary] as const,
  () => requestAnimationFrame(syncWatermarkColor),
  { immediate: true },
);

function selectMenu(path: string) {
  if (path !== route.path) void router.push(path);
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    menuSearchOpen.value = true;
  }
}

function selectSearchedMenu(event: CustomEvent<{ value?: string }>) {
  const path = event.detail.value;
  menuSearchOpen.value = false;
  if (path && navigation.items.some((item) => item.path === path)) selectMenu(path);
}

async function loadAvatar() {
  try {
    const avatar = await adminSdk.auth.getCurrentAvatar();
    const rawBody = avatar.rawBody;
    if (!rawBody?.data) throw new Error("当前管理账号没有头像数据。");
    const bytes = Uint8Array.from(atob(rawBody.data), (character) => character.charCodeAt(0));
    const nextAvatarUrl = URL.createObjectURL(new Blob([bytes], { type: rawBody.contentType || "image/png" }));
    if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl);
    avatarObjectUrl = nextAvatarUrl;
    avatarUrl.value = nextAvatarUrl;
  } catch {
    avatarUrl.value = "";
  }
}

function onTabChange(path: string) {
  if (path && path !== route.path) void router.push(path);
}
function closeTab(path: string) {
  const fallback = tabs.close(path);
  if (!fallback) return;
  void nextTick(async () => {
    if (fallback !== route.path) await router.push(fallback);
    else {
      const pageName = adminPageByPath.get(fallback)?.name;
      if (pageName) {
        const componentName = adminPageByPath.get(fallback)?.componentName || pageName;
        pageRefreshVersions.value = {
          ...pageRefreshVersions.value,
          [componentName]: (pageRefreshVersions.value[componentName] || 0) + 1,
        };
      }
      tabs.setActive(fallback);
    }
  });
}
function reorderTabs(items: TabItem[]) {
  tabs.replace(items);
}
function refreshContent() {
  const page = adminPageByPath.get(route.path);
  if (!page) return;
  const componentName = page.componentName;
  refreshingPageNames.value = [componentName];
  void nextTick(() => {
    pageRefreshVersions.value = {
      ...pageRefreshVersions.value,
      [componentName]: (pageRefreshVersions.value[componentName] || 0) + 1,
    };
  });
}
function pageInstanceKey(path: string, routeName: string | symbol | null | undefined) {
  const page = adminPageByPath.get(path);
  const key = page?.componentName || String(routeName);
  return `${key}:${pageRefreshVersions.value[key] || 0}`;
}
function requestLogout() {
  dialog.warning(t("app.logoutConfirm"), {
    confirmText: t("app.confirm"),
    onConfirm: () =>
      void auth.logout().then(() => {
        resetAdminRoutes();
        return router.replace("/login");
      }),
  });
}
function changeLocale(locale: AppLocale) {
  preferences.setLocale(locale);
}
function selectLocale(item: MenuOptionData<string>) {
  changeLocale(item.value as AppLocale);
}
function selectUser(item: MenuOptionData<string>) {
  if (item.value === "logout") requestLogout();
}
function syncWatermarkColor() {
  const mutedForeground = getComputedStyle(document.documentElement).getPropertyValue("--muted-foreground").trim();
  if (mutedForeground) watermarkColor.value = `hsl(${mutedForeground} / 0.16)`;
}
</script>

<template>
  <SAppShell
    class="bass-console-shell"
    mode="sidebar"
    :items="shellItems"
    :model-value="route.path"
    :open="layout.sidebarOpen"
    :mobile-open="layout.mobileOpen"
    :layout-props="layoutProps"
    :breadcrumb-visible="true"
    :trigger-visible="false"
    :ui="shellUi"
    expand-strategy="keep"
    @update:open="layout.sidebarOpen = $event"
    @update:mobile-open="layout.mobileOpen = $event"
    @select="selectMenu"
  >
    <template #logo><span class="console-brand-mark">B</span></template>
    <template #title><strong class="console-brand-title">Bass 管理台</strong></template>
    <template #sidebar-end><SLayoutTrigger class="console-sidebar-trigger" /></template>
    <template #header-end>
      <div class="console-header-actions">
        <SButtonIcon
          icon="lucide:search"
          size="sm"
          variant="ghost"
          :aria-label="`${t('app.search')} (Ctrl+K)`"
          :title="`${t('app.search')} (Ctrl+K)`"
          @click="menuSearchOpen = true"
        />
        <SThemeModeSwitch
          class="console-theme-switch"
          size="md"
          color="primary"
          show-icon
          aria-label="切换深浅色模式"
        />
        <SDropdownMenu :items="localeItems" placement="bottom-end" @select="selectLocale">
          <template #trigger>
            <SButton size="sm" variant="ghost" class="console-language">
              {{ preferences.locale === "zh-CN" ? "中文" : "EN" }}
            </SButton>
          </template>
        </SDropdownMenu>
        <SButtonIcon
          icon="lucide:settings-2"
          size="sm"
          variant="ghost"
          :aria-label="t('app.settings')"
          @click="preferences.themeDrawerOpen = true"
        />
        <SDropdownMenu
          :items="[{ value: 'logout', label: t('app.logout'), icon: 'lucide:log-out' }]"
          placement="bottom-end"
          @select="selectUser"
        >
          <template #trigger>
            <span class="console-user-trigger"><SAvatar :src="avatarUrl" :fallback-label="initial" size="sm" /></span>
          </template>
        </SDropdownMenu>
      </div>
    </template>
    <template #tabs>
      <SPageTabs
        class="console-tab-control"
        :items="tabs.items"
        :model-value="tabs.active"
        variant="slider"
        size="sm"
        :draggable="true"
        :middle-click-close="false"
        @update:model-value="onTabChange"
        @update:items="reorderTabs"
        @close="closeTab($event.value)"
      />
      <SButtonIcon
        class="console-tab-refresh"
        icon="lucide:rotate-cw"
        size="sm"
        variant="ghost"
        aria-label="刷新当前内容"
        @click="refreshContent"
      />
    </template>
    <main class="console-main">
      <div class="console-page-host">
        <RouterView v-slot="{ Component, route: activeRoute }">
          <Transition name="console-page-fade" mode="out-in" @after-enter="refreshingPageNames = []">
            <KeepAlive :include="cachedPageNames" :exclude="refreshingPageNames">
              <component
                :is="Component"
                :key="pageInstanceKey(activeRoute.path, activeRoute.name)"
              />
            </KeepAlive>
          </Transition>
        </RouterView>
      </div>
      <SWatermark
        v-if="preferences.settings.watermarkVisible"
        :content="preferences.settings.watermarkText"
        :font-color="watermarkColor"
        :font-size="16"
        :font-weight="600"
        :gap="[112, 96]"
        :rotate="-24"
        class="console-watermark"
      />
    </main>
  </SAppShell>
  <SDialog
    v-model:open="menuSearchOpen"
    :title="t('app.search')"
    size="md"
    :ui="{
      popup: 'w-[calc(100vw-2rem)] max-w-[560px]',
      content: 'p-0 overflow-hidden',
    }"
  >
    <SCommand
      :items="menuSearchItems"
      :placeholder="t('app.search')"
      :empty-label="t('app.noAccessibleMenus')"
      :input-props="{ autofocus: true }"
      @select="selectSearchedMenu"
    />
  </SDialog>
  <ThemeDrawer />
</template>
