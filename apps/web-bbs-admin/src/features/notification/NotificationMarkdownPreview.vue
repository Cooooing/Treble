<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import lutePath from "vditor/dist/js/lute/lute.min.js?url";
import chineseI18nPath from "vditor/dist/js/i18n/zh_CN.js?url";
import "vditor/dist/index.css";

const props = defineProps<{ markdown: string }>();
const content = ref<HTMLDivElement>();
const ready = ref(false);
let vditor: typeof import("vditor").default | undefined;

function loadScript(id: string, src: string) {
  return new Promise<void>((resolve, reject) => {
    const current = document.getElementById(id) as HTMLScriptElement | null;
    if (current?.dataset.loaded === "true") {
      resolve();
      return;
    }
    const script = current ?? document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error("Markdown renderer assets failed to load."));
    if (!current) document.head.appendChild(script);
  });
}

function render() {
  if (!content.value || !ready.value) return;
  const dark = document.documentElement.dataset.theme === "dark";
  vditor?.preview(content.value, props.markdown, {
    i18n: window.VditorI18n,
    icon: undefined,
    mode: dark ? "dark" : "light",
    hljs: { style: dark ? "github-dark" : "github", lineNumber: true, enable: true },
    anchor: 1,
    transform: (html) =>
      html.replace(/<table/g, '<div class="table-wrap"><table').replace(/<\/table>/g, "</table></div>"),
  });
}

onMounted(async () => {
  await loadScript("vditorLuteScript", lutePath);
  await loadScript("trebleVditorI18nScript", chineseI18nPath);
  vditor = (await import("vditor")).default;
  ready.value = true;
  render();
  window.addEventListener("treble-theme-change", render);
});

watch(() => props.markdown, render);
onUnmounted(() => window.removeEventListener("treble-theme-change", render));
</script>

<template>
  <div ref="content" class="vditor-reset notification-markdown-content" />
</template>

<style scoped>
.notification-markdown-content {
  box-sizing: border-box;
  min-height: 260px;
  max-height: 460px;
  overflow: auto;
  padding: 16px;
  color: var(--foreground);
}
</style>
