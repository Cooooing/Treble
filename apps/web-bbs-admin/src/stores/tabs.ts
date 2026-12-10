import { computed, ref, watch } from "vue";
import { defineStore } from "pinia";
import { useNavigationStore } from "./navigation";

export interface TabItem {
  [key: `data-${string}`]: string | number | boolean | undefined;
  value: string;
  label: string;
  icon: string;
}

export const useTabStore = defineStore("tabs", () => {
  const active = ref("");
  const navigation = useNavigationStore();
  const items = ref<TabItem[]>([]);
  const available = computed(() => navigation.items);
  function setActive(path: string) {
    const page = available.value.find((item) => item.path === path);
    if (!page) return;
    if (!items.value.some((item) => item.value === path)) items.value.push({ value: path, label: page.title, icon: page.icon });
    active.value = path;
  }
  function close(path: string) {
    const index = items.value.findIndex((item) => item.value === path);
    if (index >= 0) items.value.splice(index, 1);
    if (path !== active.value) return undefined;
    const fallback =
      (index >= 0 ? items.value[Math.max(0, index - 1)] : items.value[items.value.length - 1])?.value ||
      items.value[0]?.value ||
      navigation.home;
    active.value = fallback;
    return fallback;
  }
  function replace(nextItems: TabItem[]) {
    const knownPaths = new Set(available.value.map((item) => item.path));
    const uniqueItems = new Map<string, TabItem>();
    nextItems.forEach((item) => {
      if (knownPaths.has(item.value) && !uniqueItems.has(item.value)) uniqueItems.set(item.value, item);
    });
    items.value = [...uniqueItems.values()];
  }
  watch(
    available,
    (pages) => {
      items.value = items.value
        .filter((item) => pages.some((page) => page.path === item.value))
        .map((item) => ({ ...item, label: pages.find((page) => page.path === item.value)?.title || item.label }));
      if (!items.value.length && pages[0]) setActive(pages[0].path);
    },
    { immediate: true },
  );
  return { active, items, setActive, close, replace };
});
