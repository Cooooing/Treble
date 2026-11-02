<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import Icon from "@/components/ui/Icon.vue";
import type { BadgeDraft } from "@bass/bbs-sdk-fetch/models/BadgeDraft";
import type { BadgePreviewInput } from "@/services/badge";
import {
  deleteBadgeDraft,
  listBadgeDrafts,
  makerRenderRequestPath,
  renderMakerBadgePreview,
  saveBadgeDraft,
  uploadBadgeFont,
  uploadBadgeImage,
} from "@/services/badge";

type MakerBadge = Omit<BadgePreviewInput, "backcolor" | "fontcolor"> & {
  backcolor: string[];
  fontcolor: string[];
  deg: string;
  fontDeg: string;
  barradiusAuto: boolean;
  barlenAuto: boolean;
  fontname: string;
  imageUrl?: string;
  fontUrl?: string;
};

const defaultBadge: MakerBadge = {
  txt: "摸鱼者事竟成",
  backcolor: ["#ed8f26"],
  fontcolor: ["#ffffff"],
  shadow: "0.8",
  way: "top-left",
  deg: "0",
  fontway: "bottom",
  fontDeg: "0",
  fontsize: "15",
  anime: "5",
  scale: "0.79",
  border: "3",
  size: "32",
  barradius: "16",
  barlen: "",
  barradiusAuto: true,
  barlenAuto: true,
  fontname: "",
};

const badge = reactive<MakerBadge>(structuredClone(defaultBadge));
const fontPicker = ref<HTMLInputElement>();
const imagePicker = ref<HTMLInputElement>();
const previewURL = ref("");
const embedURL = ref("");
const previewSVG = ref("");
const error = ref("");
const copiedType = ref<"url" | "attr" | "">("");
const uploadProgress = ref("");
const draftID = ref<string>();
const draftsOpen = ref(false);
const drafts = ref<BadgeDraft[]>([]);
const draftPreviews = ref<Record<string, string>>({});
const draftBusy = ref(false);
const draftFeedback = ref("");
let objectURL = "";
let renderTimer: ReturnType<typeof setTimeout> | undefined;

const directions = [
  ["top", "↑ 往上"],
  ["bottom", "↓ 往下"],
  ["left", "← 往左"],
  ["right", "→ 往右"],
  ["top-left", "↖ 往左上角"],
  ["top-right", "↗ 往右上角"],
  ["bottom-left", "↙ 往左下角"],
  ["bottom-right", "↘ 往右下角"],
  ["custom", "⌁ 自定义角度"],
] as const;

const renderInput = computed<BadgePreviewInput>(() => ({
  txt: badge.txt,
  backcolor: badge.backcolor.map((value) => value.replace("#", "")).join(","),
  fontcolor: badge.fontcolor.map((value) => value.replace("#", "")).join(","),
  shadow: badge.shadow,
  way: badge.backcolor.length > 1 ? (badge.way === "custom" ? `${badge.deg}deg` : badge.way) : "",
  fontway: badge.fontcolor.length > 1 ? (badge.fontway === "custom" ? `${badge.fontDeg}deg` : badge.fontway) : "",
  fontsize: badge.fontsize,
  anime: badge.anime,
  scale: badge.scale,
  border: badge.border,
  size: badge.size,
  barradius: badge.barradiusAuto ? "" : badge.barradius,
  barlen: badge.barlenAuto ? "" : badge.barlen,
  imageAssetId: badge.imageAssetId,
  fontAssetId: badge.fontAssetId,
}));
const hasImageAsset = computed(() => Boolean(badge.imageAssetId));
function reset() {
  Object.assign(badge, structuredClone(defaultBadge));
  draftID.value = undefined;
}

function draftPreviewInput(draft: BadgeDraft): BadgePreviewInput | undefined {
  const spec = draft.renderSpec;
  if (!spec?.imageAssetId) return undefined;

  return {
    imageAssetId: spec.imageAssetId,
    txt: spec.text || "",
    backcolor: spec.backgroundColors?.join(",") || "",
    fontcolor: spec.textColors?.join(",") || "",
    shadow: String(spec.shadow || ""),
    way: spec.backgroundDirection || "",
    fontway: spec.textDirection || "",
    fontsize: String(spec.textSize || ""),
    anime: String(spec.animationSeconds || ""),
    scale: String(spec.scale || ""),
    border: String(spec.border || ""),
    size: String(spec.size || ""),
    barradius: String(spec.textBarRadius || ""),
    barlen: String(spec.textBarLength || ""),
    fontAssetId: spec.fontAssetId,
  };
}

function clearDraftPreviews() {
  Object.values(draftPreviews.value).forEach((url) => URL.revokeObjectURL(url));
  draftPreviews.value = {};
}

async function renderDraftPreviews() {
  clearDraftPreviews();
  const rendered = await Promise.all(
    drafts.value.map(async (draft) => {
      const input = draftPreviewInput(draft);
      if (!draft.id || !input) return undefined;

      try {
        const svg = await renderMakerBadgePreview(input);
        return [draft.id, URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))] as const;
      } catch {
        return undefined;
      }
    }),
  );
  draftPreviews.value = Object.fromEntries(rendered.filter((item): item is readonly [string, string] => Boolean(item)));
}

async function openDrafts() {
  try {
    draftBusy.value = true;
    drafts.value = await listBadgeDrafts();
    draftsOpen.value = true;
    await renderDraftPreviews();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "草稿箱加载失败，请稍后重试。";
  } finally {
    draftBusy.value = false;
  }
}
async function saveDraft() {
  try {
    draftBusy.value = true;
    const draft = await saveBadgeDraft(draftID.value, badge.txt || "未命名徽章", renderInput.value);
    draftID.value = draft?.id;
    draftFeedback.value = "草稿已保存。";
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "草稿保存失败，请稍后重试。";
  } finally {
    draftBusy.value = false;
  }
}
function editDraft(draft: BadgeDraft) {
  draftID.value = draft.id;
  const spec = draft.renderSpec;
  badge.imageAssetId = spec?.imageAssetId;
  badge.txt = spec?.text || "";
  badge.backcolor = (spec?.backgroundColors || badge.backcolor).map((color) => `#${color.replace("#", "")}`);
  badge.fontcolor = (spec?.textColors || badge.fontcolor).map((color) => `#${color.replace("#", "")}`);
  badge.fontAssetId = spec?.fontAssetId;
  draftsOpen.value = false;
  draftFeedback.value = `正在编辑草稿「${draft.name || "未命名徽章"}」。`;
}
async function removeDraft(draftID: string) {
  try {
    draftBusy.value = true;
    await deleteBadgeDraft(draftID);
    drafts.value = drafts.value.filter((draft) => draft.id !== draftID);
    const preview = draftPreviews.value[draftID];
    if (preview) URL.revokeObjectURL(preview);
    delete draftPreviews.value[draftID];
    draftFeedback.value = "草稿已删除。";
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "草稿删除失败，请稍后重试。";
  } finally {
    draftBusy.value = false;
  }
}
function addBackgroundColor() {
  badge.backcolor.push("#ffffff");
}
function removeBackgroundColor(index: number) {
  if (badge.backcolor.length > 1) badge.backcolor.splice(index, 1);
}
function addFontColor() {
  badge.fontcolor.push("#000000");
}
function removeFontColor(index: number) {
  badge.fontcolor.splice(index, 1);
}
function setBarRadiusAuto() {
  if (!badge.barradiusAuto) badge.barradius = String(Math.floor(Number(badge.size || 32) / 2));
}
async function copy(value: string, type: "url" | "attr") {
  try {
    await navigator.clipboard.writeText(value);
    copiedType.value = type;
    window.setTimeout(() => {
      copiedType.value = "";
    }, 1500);
  } catch {
    error.value = "浏览器未授予剪贴板权限，请手动复制。";
  }
}
async function loadImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    error.value = "请选择 PNG、JPEG、GIF 或 WebP 图片。";
    return;
  }
  try {
    error.value = "";
    uploadProgress.value = "准备上传…";
    const uploaded = await uploadBadgeImage(file, (progress) => (uploadProgress.value = `上传中 ${progress}%`));
    badge.imageAssetId = uploaded.assetId;
    badge.imageUrl = uploaded.url;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "图片上传失败。";
  } finally {
    uploadProgress.value = "";
  }
}
async function loadFont(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    // Drop any hot-reloaded legacy Base64 state before requesting a new URL.
    badge.fontAssetId = undefined;
    badge.fontUrl = "";
    badge.fontname = "";
    uploadProgress.value = "准备上传字体…";
    const uploaded = await uploadBadgeFont(file, (progress) => (uploadProgress.value = `字体上传中 ${progress}%`));
    badge.fontAssetId = uploaded.assetId;
    badge.fontUrl = uploaded.url;
    badge.fontname = file.name;
  } catch (cause) {
    error.value = cause instanceof Error ? `字体上传失败：${cause.message}` : "字体上传失败，请重试。";
  } finally {
    uploadProgress.value = "";
  }
}
onMounted(() => {
  // A running Vite page can retain the old in-memory `font` field after the
  if (badge.fontname && !badge.fontAssetId) {
    error.value = "当前字体来自旧页面状态，请重新上传字体后再生成预览。";
  }
});
async function refreshPreview() {
	if (!hasImageAsset.value) {
		URL.revokeObjectURL(objectURL);
		objectURL = "";
		previewURL.value = "";
		previewSVG.value = "";
		embedURL.value = "";
		return;
	}
  try {
    error.value = "";
    const input = renderInput.value;
    const [svg, path] = await Promise.all([renderMakerBadgePreview(input), makerRenderRequestPath(input)]);
    const nextURL = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    URL.revokeObjectURL(objectURL);
    objectURL = nextURL;
    previewURL.value = nextURL;
    previewSVG.value = svg;
    embedURL.value = `${location.origin}/api/bbs${path}`;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "徽章预览生成失败，请检查图标地址和参数。";
  }
}
watch(
  badge,
  () => {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => void refreshPreview(), 250);
  },
  { deep: true, immediate: true },
);
onBeforeUnmount(() => {
  URL.revokeObjectURL(objectURL);
  clearDraftPreviews();
});
</script>

<template>
  <article class="container">
    <main>
      <section class="maker-hero">
        <header><h1>徽章生成器</h1></header>
        <section class="preview" aria-live="polite">
          <button
            type="button"
            class="copy"
            :class="{ 'copy--done': copiedType === 'url' }"
            :data-tip="copiedType === 'url' ? '地址已复制' : '复制地址'"
            aria-label="复制徽章地址"
            @click="copy(embedURL, 'url')"
          >
            <Icon name="copy" />
          </button>
          <img v-if="previewURL" :src="previewURL" alt="生成的徽章预览" />
          <span v-else>{{ hasImageAsset ? "正在生成预览…" : "请先上传徽章图片" }}</span>
          <button
            type="button"
            class="copy"
            :class="{ 'copy--done': copiedType === 'attr' }"
            :data-tip="copiedType === 'attr' ? '属性已复制' : '复制属性'"
            aria-label="复制嵌入属性"
            @click="copy(previewSVG, 'attr')"
          >
            <Icon name="code-slash" />
          </button>
        </section>
      </section>
      <p class="upload-feedback" aria-live="polite">{{ uploadProgress }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <section class="form" aria-label="徽章参数">
        <label class="field" title="图标图片地址"
          ><span class="prefix-icon"><Icon name="image" /></span
          ><span class="field__label">上传徽章图片</span
          ><span class="image-actions"
            ><img v-if="badge.imageUrl" :src="badge.imageUrl" alt="已上传的徽章图片" /><button
              type="button"
              class="file-button"
              aria-label="上传图片"
              title="上传图片"
              @click.prevent="imagePicker?.click()"
            >
              <Icon name="cloud-arrow-up" /></button></span
          >
          <input
            ref="imagePicker"
            class="hidden"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            @change="loadImage"
        /></label>
        <label class="field" title="文字条内容"
          ><span class="prefix-icon"><Icon name="type" /></span
          ><input v-model="badge.txt" type="text" aria-label="文字条内容"
        /></label>
        <section v-if="badge.txt" class="color-group" aria-label="背景色设置">
          <div class="colors">
            <div class="color-heading">
              <span class="prefix-icon"><Icon name="paint-bucket" /></span>
              <span class="color-label">背景色</span>
              <span class="color-actions">
                <button type="button" class="info" aria-label="多个颜色将生成渐变效果" title="多个颜色将生成渐变效果">
                  <Icon name="info-circle-fill" />
                </button>
                <button
                  type="button"
                  class="add"
                  aria-label="添加背景色"
                  title="添加背景色"
                  @click="addBackgroundColor"
                >
                  <Icon name="plus-circle" />
                </button>
              </span>
            </div>
            <div class="swatches">
              <span v-for="(color, index) in badge.backcolor" :key="`${index}-${color}`" class="color"
                ><input v-model="badge.backcolor[index]" type="color" :aria-label="`背景色 ${index + 1}`" /><button
                  v-if="badge.backcolor.length > 1"
                  type="button"
                  aria-label="删除背景色"
                  title="删除背景色"
                  @click="removeBackgroundColor(index)"
                >
                  <Icon name="dash-circle" /></button
              ></span>
            </div>
          </div>
          <div v-if="badge.backcolor.length > 1" class="inline">
            <select v-model="badge.way" aria-label="背景渐变方向">
              <option v-for="[value, label] in directions" :key="value" :value="value">{{ label }}</option></select
            ><label v-if="badge.way === 'custom'"
              >角度 <input v-model="badge.deg" type="number" min="0" max="360"
            /></label>
          </div>
        </section>
        <section v-if="badge.txt" class="color-group" aria-label="文字颜色设置">
          <div class="colors">
            <div class="color-heading">
              <span class="prefix-icon"><Icon name="palette" /></span>
              <span class="color-label">文字颜色</span>
              <span class="color-actions">
                <button type="button" class="info" aria-label="多个颜色将生成渐变颜色" title="多个颜色将生成渐变颜色">
                  <Icon name="info-circle-fill" />
                </button>
                <button type="button" class="add" aria-label="添加文字色" title="添加文字色" @click="addFontColor">
                  <Icon name="plus-circle" />
                </button>
              </span>
            </div>
            <div v-if="badge.fontcolor.length > 0" class="swatches">
              <span v-for="(color, index) in badge.fontcolor" :key="`${index}-${color}`" class="color"
                ><input v-model="badge.fontcolor[index]" type="color" :aria-label="`文字颜色 ${index + 1}`" /><button
                  type="button"
                  aria-label="删除文字色"
                  title="删除文字色"
                  @click="removeFontColor(index)"
                >
                  <Icon name="dash-circle" /></button
              ></span>
            </div>
          </div>
          <div v-if="badge.fontcolor.length > 1" class="inline">
            <select v-model="badge.fontway" aria-label="文字渐变方向">
              <option v-for="[value, label] in directions" :key="value" :value="value">{{ label }}</option></select
            ><label v-if="badge.fontway === 'custom'"
              >角度 <input v-model="badge.fontDeg" type="number" min="0" max="360"
            /></label>
          </div>
        </section>
        <label class="field" title="尺寸（包含边距）"
          ><span class="prefix-icon"><Icon name="slash-circle" /></span
          ><input v-model="badge.size" type="number" aria-label="尺寸（包含边距）" /></label
        ><label class="field" title="字体大小"
          ><span class="prefix-icon"><Icon name="fonts" /></span
          ><input v-model="badge.fontsize" type="number" min="1" aria-label="字体大小" /></label
        ><label class="field" title="阴影大小"
          ><span class="prefix-icon"><Icon name="shadows" /></span
          ><input v-model="badge.shadow" type="number" min="0" step="0.1" aria-label="阴影大小" /></label
        ><label class="field" title="动画时间"
          ><span class="prefix-icon"><Icon name="hourglass" /></span
          ><input v-model="badge.anime" type="number" min="0" step="0.1" aria-label="动画时间" /></label
        ><label class="field" title="放大倍数"
          ><span class="prefix-icon"><Icon name="zoom-in" /></span
          ><input v-model="badge.scale" type="number" min="0" step="0.01" aria-label="放大倍数" /></label
        ><label class="field" title="边距"
          ><span class="prefix-icon"><Icon name="bounding-box-circles" /></span
          ><input v-model="badge.border" type="number" min="0" aria-label="边距"
        /></label>
        <label v-if="badge.txt" class="field" title="文字条圆角"
          ><span class="prefix-icon"><Icon name="usb-c" /></span
          ><input
            v-model="badge.barradius"
            type="number"
            min="0"
            :readonly="badge.barradiusAuto"
            aria-label="文字条圆角"
          /><span class="checkbox"
            ><input v-model="badge.barradiusAuto" type="checkbox" @change="setBarRadiusAuto" /> 自动</span
          ></label
        ><label v-if="badge.txt" class="field" title="文字条长度"
          ><span class="prefix-icon"><Icon name="arrows" /></span
          ><input
            v-model="badge.barlen"
            type="number"
            min="0"
            :readonly="badge.barlenAuto"
            aria-label="文字条长度"
          /><span class="checkbox"><input v-model="badge.barlenAuto" type="checkbox" /> 自动</span></label
        >
        <label v-if="badge.txt" class="font"
          ><span
            ><Icon name="file-earmark-font" /> 自定义字体：{{ badge.fontname
            }}<em v-if="badge.fontname && badge.fontAssetId">已上传</em><em v-else-if="badge.fontname">上传未完成</em></span
          ><input ref="fontPicker" class="hidden" type="file" accept=".ttf,.otf,.woff,.woff2" @change="loadFont" />
          <button type="button" aria-label="上传自定义字体" title="上传自定义字体" @click="fontPicker?.click()">
            <Icon name="cloud-arrow-up" /></button
        ></label>
        <div class="draft-actions">
          <button type="button" class="reset" @click="reset"><Icon name="refresh" /> 重置</button>
          <button type="button" class="secondary-action" @click="openDrafts">草稿箱</button>
          <button type="button" class="primary-action" :disabled="draftBusy" @click="saveDraft">存草稿</button>
        </div>
        <p v-if="draftFeedback" class="draft-feedback" aria-live="polite">{{ draftFeedback }}</p>
      </section>
    </main>
    <div v-if="draftsOpen" class="draft-dialog" role="presentation" @click.self="draftsOpen = false">
      <section aria-label="徽章草稿箱" aria-modal="true" class="draft-dialog__panel" role="dialog">
        <header>
          <h2>草稿箱</h2>
          <button aria-label="关闭草稿箱" type="button" @click="draftsOpen = false">×</button>
        </header>
        <p v-if="draftBusy" class="draft-dialog__empty">正在处理草稿…</p>
        <p v-else-if="!drafts.length" class="draft-dialog__empty">草稿箱为空。</p>
        <article v-for="draft in drafts" :key="draft.id" class="draft-dialog__item">
          <span class="draft-dialog__preview">
            <img v-if="draft.id && draftPreviews[draft.id]" :src="draftPreviews[draft.id]" :alt="draft.name || '草稿徽章预览'" />
            <span v-else class="draft-dialog__preview-fallback">{{ draft.name || "未命名徽章" }}</span>
          </span>
          <span class="draft-dialog__item-actions"
            ><button type="button" @click="editDraft(draft)">编辑</button
            ><button v-if="draft.id !== undefined" type="button" @click="removeDraft(draft.id)">删除</button></span
          >
        </article>
      </section>
    </div>
  </article>
</template>

<style scoped>
:global(body) {
  background: var(--color-bg-canvas);
  color: var(--color-text);
  font:
    14px "HarmonyOS",
    "Helvetica Neue",
    "Luxi Sans",
    "DejaVu Sans",
    "Hiragino Sans GB",
    "Microsoft YaHei",
    sans-serif;
}
.container {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 680px;
  min-height: auto;
  margin: 0 auto;
  padding: 0 1rem;
}
.maker-hero {
  flex: 0 0 auto;
  align-self: auto;
  width: 100vw;
  padding: 14px 0 10px;
  background: var(--color-bg-subtle);
  text-align: center;
}
h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}
main {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 0 0 16px;
}
.preview {
  display: grid;
  grid-template-columns: 32px minmax(0, max-content) 32px;
  align-items: center;
  justify-content: center;
  width: fit-content;
  max-width: min(100%, 440px);
  min-height: 40px;
  margin: 0.375rem auto 0;
  column-gap: 0.5rem;
}
.preview :deep(.icon) {
  width: 16px;
  height: 16px;
}
.preview img {
  display: block;
  max-width: min(100%, 360px);
  max-height: 40px;
  margin: 0 auto;
}
.preview span,
.auto {
  color: #777;
}
.auto {
  margin-left: 0.25rem;
}
.copy,
.add,
.color button {
  cursor: pointer;
  border: 0;
  color: var(--color-text-muted);
  background: var(--color-bg-surface);
}
.copy {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  min-width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: 12px;
}
.copy:hover,
.copy:focus-visible {
  background: transparent;
  color: var(--color-primary);
}
.copy::after {
  position: absolute;
  z-index: 1;
  top: calc(100% + 6px);
  left: 50%;
  padding: 4px 7px;
  border-radius: 3px;
  background: var(--color-text-strong);
  color: var(--color-text-inverse);
  content: attr(data-tip);
  font-size: 12px;
  line-height: 1;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -2px);
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
  white-space: nowrap;
}
.copy:hover::after,
.copy:focus-visible::after,
.copy--done::after {
  opacity: 1;
  transform: translate(-50%, 0);
}
.copy--done {
  color: var(--color-success);
}
.form {
  display: grid;
  grid-template-columns: 1fr;
  width: min(100%, 400px);
  gap: 6px;
  margin-top: 0;
  padding: 10px 12px 12px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.form > * {
  margin: 0;
}
.field,
.font {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  min-height: 34px;
  width: 100%;
  gap: 0.5rem;
  padding: 0 0.5rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 4px;
  background: var(--color-bg-surface);
}
.prefix-icon {
  display: inline-grid;
  flex: 0 0 2em;
  width: 2em;
  place-items: center;
  color: var(--color-text-muted);
}
.prefix-icon :deep(.icon) {
  width: 1.25em;
  height: 1.25em;
}
.field input {
  min-width: 0;
  flex: 1;
  height: 28px;
  margin: 0;
  padding: 0;
  border: 0 !important;
  border-radius: 0;
  box-shadow: none;
  outline: 0;
  color: inherit;
  font: inherit;
  background: transparent;
  transform: none !important;
  transition: none !important;
}
.field img {
  width: 2em;
  height: 2em;
  border-radius: 1em;
  object-fit: cover;
}
.field__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.image-actions {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 0.5rem;
  margin-left: auto;
}
.checkbox {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  height: 100%;
  white-space: nowrap;
}
.checkbox input {
  width: 16px;
  min-width: 16px;
  height: 16px;
  flex: 0 0 16px;
  margin: 0;
  vertical-align: middle;
}
input:focus,
input:focus-visible,
select:focus,
select:focus-visible,
button:focus,
button:focus-visible {
  outline: 0;
  box-shadow: none !important;
  transform: none !important;
}
.field:focus-within,
.inline:focus-within,
.font:focus-within {
  border-color: var(--color-focus-ring);
  box-shadow: none;
}
.field:has(.file-button:focus),
.font:has(button:focus) {
  border-color: var(--color-border-strong);
}
.field,
.inline,
.font,
.copy,
.reset {
  transition: none;
}
.colors {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.375rem;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
}
.color-group {
  box-sizing: border-box;
  display: grid;
  gap: 0.375rem;
  width: 100%;
  padding: 0.25rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 4px;
  background: var(--color-bg-subtle);
}
.color-heading {
  display: flex;
  align-items: center;
  min-height: 30px;
  padding: 0 0.5rem;
}
.color-heading .prefix-icon {
  margin-right: 0.5rem;
}
.color-label {
  color: var(--color-text-muted);
  font-size: 13px;
}
.color-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  margin-left: auto;
}
.info {
  display: grid;
  place-items: center;
  width: 1em;
  height: 1em;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  cursor: help;
}
.info :deep(.icon) {
  width: 1em;
  height: 1em;
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: flex-start;
  min-height: 38px;
  gap: 0.5rem;
  margin: 0;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 4px;
  background: var(--color-bg-surface);
}
.color {
  position: relative;
  display: inline-flex;
  align-items: center;
  margin: 0;
}
.color input {
  box-sizing: border-box;
  width: 1.875rem;
  height: 1.875rem;
  padding: 0;
  border: 2px solid var(--color-bg-surface);
  border-radius: 50%;
  appearance: none;
  background: transparent;
  cursor: pointer;
  overflow: hidden;
  box-shadow: 0 0 0 1px var(--color-border-strong);
}
.color input::-webkit-color-swatch-wrapper {
  padding: 0;
}
.color input::-webkit-color-swatch {
  border: 0;
  border-radius: 50%;
}
.color button {
  position: absolute;
  right: -0.1rem;
  bottom: 0.2rem;
  display: grid;
  place-items: center;
  width: 0.8rem;
  height: 0.8rem;
  padding: 0;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 2px rgba(0, 0, 0, 0.3);
  color: var(--color-text-muted);
  opacity: 0;
  transition: opacity 0.12s ease;
}
.color:hover button,
.color:focus-within button {
  opacity: 1;
}
.color button :deep(.icon) {
  width: 0.8rem;
  height: 0.8rem;
}
.add {
  display: inline-grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
}
.add :deep(.icon) {
  width: 1.25rem;
  height: 1.25rem;
}
.inline {
  display: flex;
  align-items: center;
  min-height: 34px;
  gap: 0.5rem;
  padding: 0 0.25rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 4px;
  background: var(--color-bg-surface);
}
.color-group .inline {
  box-sizing: border-box;
  min-height: 32px;
  padding: 0 0.25rem;
  border: 1px solid var(--color-border-strong);
  background: var(--color-bg-surface);
}
select,
.inline input {
  min-height: 30px;
  padding: 0 0.6rem;
  border: 0;
  border-radius: 4px;
  color: inherit;
  background: transparent;
}
.inline select {
  flex: 1;
}
.inline label {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.font {
  justify-content: space-between;
}
.font span {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.font em {
  color: var(--color-text-muted);
  font-size: 12px;
  font-style: normal;
}
.font button,
.reset {
  cursor: pointer;
  min-height: 30px;
  padding: 0 0.7rem;
  border: 1px solid var(--color-primary);
  border-radius: 4px;
  color: var(--color-primary);
  background: var(--color-bg-surface);
  font: inherit;
}
.file-button,
.font button {
  display: inline-grid;
  place-items: center;
  width: 30px;
  min-width: 30px;
  height: 30px;
  padding: 0;
}
.file-button,
.font button {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none !important;
  color: var(--color-text-muted);
  outline: 0;
  transform: none !important;
  transition: none !important;
}
.file-button:hover,
.file-button:focus,
.font button:hover,
.font button:focus {
  border: 0;
  background: transparent;
  box-shadow: none !important;
  color: var(--color-primary);
}
.file-button :deep(.icon),
.font button :deep(.icon) {
  width: 1.25rem;
  height: 1.25rem;
}
.upload-field {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  margin: 0;
  border-radius: 4px;
  cursor: pointer;
}
.upload-field:focus-within {
  border-color: var(--color-focus-ring);
}
.reset {
  width: 100%;
}
.reset:focus-visible {
  outline: 2px solid var(--color-focus-ring);
  outline-offset: 2px;
}
.draft-actions {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: center;
  gap: 0.5rem;
}
.draft-actions .reset {
  width: auto;
}
.secondary-action,
.primary-action {
  min-height: 30px;
  padding: 0 0.7rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 4px;
  background: var(--color-bg-surface);
  color: var(--color-text);
  cursor: pointer;
  font: inherit;
  transition: none;
}
.primary-action {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.primary-action:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.draft-feedback {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
  text-align: center;
}
.draft-dialog {
  position: fixed;
  z-index: 1200;
  inset: 0;
  display: grid;
  padding: 1rem;
  place-items: center;
  background: rgb(0 0 0 / 48%);
}
.draft-dialog__panel {
  width: min(100%, 30rem);
  max-height: min(70dvh, 36rem);
  overflow: auto;
  padding: 1rem;
  border: 1px solid var(--layer-border-color);
  border-radius: 4px;
  background: var(--layer-background-color);
  box-shadow: var(--shadow-overlay);
}
.draft-dialog__panel header,
.draft-dialog__item,
.draft-dialog__item-actions {
  display: flex;
  align-items: center;
}
.draft-dialog__panel header {
  justify-content: space-between;
}
.draft-dialog__panel h2 {
  margin: 0;
  font-size: 1rem;
}
.draft-dialog__panel header button,
.draft-dialog__item button {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  cursor: pointer;
  font: inherit;
}
.draft-dialog__item {
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 0;
  border-top: 1px solid var(--layer-border-color);
}
.draft-dialog__preview {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  min-height: 32px;
}
.draft-dialog__preview img {
  display: block;
  max-width: 100%;
  max-height: 40px;
}
.draft-dialog__preview-fallback {
  overflow: hidden;
  color: var(--color-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.draft-dialog__item-actions {
  flex: 0 0 auto;
  gap: 0.5rem;
}
.draft-dialog__empty {
  color: var(--color-text-muted);
}
.error {
  width: min(100%, 400px);
  margin: 0.75rem 0 0;
  color: #b42318;
}
.upload-feedback {
  min-height: 14px;
  margin: 8px 0 0;
  color: var(--color-text-muted);
  font-size: 12px;
}
footer {
  margin: 0.75rem 0 0.5rem;
  text-align: center;
  color: #777;
  font-size: 0.9rem;
}
footer p {
  margin: 0.2rem 0;
}
.hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  clip: rect(0 0 0 0);
  overflow: hidden;
  white-space: nowrap;
}
@media (max-width: 640px) {
  .container {
    padding: 0 0.75rem;
  }
}
</style>
