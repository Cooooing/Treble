import { sha256 as sha256Fallback } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { RenderMakerBadgeRequest } from "@bass/bbs-sdk-fetch/apis/BadgeService";
import { bbsClient, bbsFetch } from "@/utils/sdk";

const makerMaxUploadBytes = 3 * 1024 * 1024;

// BadgePreviewInput 保留 Maker 表单使用的字符串输入，发送请求时统一转换为强类型 RenderSpec。
export interface BadgePreviewInput {
  imageAssetId?: string;
  txt: string;
  backcolor: string;
  fontcolor: string;
  shadow: string;
  way: string;
  fontway: string;
  fontsize: string;
  anime: string;
  scale: string;
  border: string;
  size: string;
  barradius: string;
  barlen: string;
  fontAssetId?: string;
}

function optionalNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function colors(value: string) {
  return value
    .split(",")
    .map((color) => color.trim())
    .filter(Boolean);
}

// makerRenderRequest 将表单输入转换为 SDK 生成的 Maker GET 参数。
function makerRenderRequest(input: BadgePreviewInput): RenderMakerBadgeRequest {
  return {
    renderSpecImageAssetId: input.imageAssetId,
    renderSpecText: input.txt,
    renderSpecBackgroundColors: colors(input.backcolor),
    renderSpecTextColors: colors(input.fontcolor),
    renderSpecBackgroundDirection: input.way || undefined,
    renderSpecTextDirection: input.fontway || undefined,
    renderSpecSize: optionalNumber(input.size),
    renderSpecBorder: optionalNumber(input.border),
    renderSpecTextBarLength: optionalNumber(input.barlen),
    renderSpecTextSize: optionalNumber(input.fontsize),
    renderSpecTextBarRadius: optionalNumber(input.barradius),
    renderSpecScale: optionalNumber(input.scale),
    renderSpecShadow: optionalNumber(input.shadow),
    renderSpecAnimationSeconds: optionalNumber(input.anime),
    renderSpecFontAssetId: input.fontAssetId,
  };
}

function makerRenderSpec(input: BadgePreviewInput) {
  return {
    imageAssetId: input.imageAssetId,
    text: input.txt,
    backgroundColors: colors(input.backcolor),
    textColors: colors(input.fontcolor),
    backgroundDirection: input.way || undefined,
    textDirection: input.fontway || undefined,
    size: optionalNumber(input.size),
    border: optionalNumber(input.border),
    textBarLength: optionalNumber(input.barlen),
    textSize: optionalNumber(input.fontsize),
    textBarRadius: optionalNumber(input.barradius),
    scale: optionalNumber(input.scale),
    shadow: optionalNumber(input.shadow),
    animationSeconds: optionalNumber(input.anime),
    fontAssetId: input.fontAssetId,
  };
}

// makerRenderRequestPath uses generated SDK query names so copied URLs exactly
// match the authenticated GET contract.
export async function makerRenderRequestPath(input: BadgePreviewInput) {
  const request = await bbsClient.badge.renderMakerBadgeRequestOpts(makerRenderRequest(input));
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(request.query || {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item != null) query.append(key, String(item));
    }
  }
  const encodedQuery = query.toString();
  return encodedQuery ? `${request.path}?${encodedQuery}` : request.path;
}

// renderMakerBadgePreview sends the generated authenticated GET contract and returns raw SVG.
export async function renderMakerBadgePreview(input: BadgePreviewInput) {
  const path = await makerRenderRequestPath(input);
  const response = await bbsFetch(path, {
    method: "GET",
  });
  if (!response.ok) throw new Error("徽章预览生成失败，请登录后检查资源地址和参数。");
  return response.text();
}

// renderPublishedBadgePath 由生成 SDK 生成主站公开渲染地址。
export async function renderPublishedBadgePath(badgeCode: string) {
  const request = await bbsClient.badge.renderPublishedBadgeRequestOpts({ code: badgeCode });
  const query = new URLSearchParams(request.query as Record<string, string>).toString();
  return query ? `${request.path}?${query}` : request.path;
}

export async function saveBadgeDraft(draftID: string | undefined, name: string, input: BadgePreviewInput) {
  const result = await bbsClient.badge.upsertBadgeDraft({
    upsertBadgeDraftReq: {
      draftId: draftID,
      name,
      description: "",
      renderSpec: makerRenderSpec(input),
    },
  });
  return result.draft;
}

export async function listBadgeDrafts() {
  const result = await bbsClient.badge.listBadgeDrafts({ body: {} });
  return result.rows || [];
}

export async function deleteBadgeDraft(draftId: string) {
  await bbsClient.badge.deleteBadgeDraft({ deleteBadgeDraftReq: { draftId } });
}

export async function uploadBadgeImage(file: File, onProgress?: (progress: number) => void) {
  if (!new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]).has(file.type)) {
    throw new Error("仅支持 JPEG、PNG、GIF 或 WebP 图片。");
  }
  if (file.size <= 0 || file.size > makerMaxUploadBytes) throw new Error("图片文件必须在 3 MiB 以内。");
  const content = new Uint8Array(await file.arrayBuffer());
  const hash = await sha256(content);
  const prepared = await bbsClient.asset.prepareBadgeImageUpload({
    prepareBadgeImageUploadReq: { hash, mimeType: file.type, size: content.byteLength.toString() },
  });
  if (prepared.assetId == null) await postToObjectStorage(prepared.uploadUrl, prepared.formFields, file, onProgress);
  const completed = await waitForBadgeImage(hash);
  if (!completed.assetId || !completed.imageUrl) throw new Error("图片资源无效，请重试。");
  return { assetId: completed.assetId, url: completed.imageUrl };
}

// uploadBadgeFont uploads an allowed font and returns its Platform asset ID.
export async function uploadBadgeFont(file: File, onProgress?: (progress: number) => void) {
  const mimeType = fontMimeType(file);
  if (!mimeType) throw new Error("仅支持 TTF、OTF、WOFF 或 WOFF2 字体文件。");
  if (file.size <= 0 || file.size > makerMaxUploadBytes) throw new Error("字体文件必须在 3 MiB 以内。");
  const content = new Uint8Array(await file.arrayBuffer());
  const hash = await sha256(content);
  const prepared = await bbsClient.asset.prepareBadgeFontUpload({
    prepareBadgeFontUploadReq: { hash, mimeType, size: content.byteLength.toString() },
  });
  if (prepared.assetId == null) await postToObjectStorage(prepared.uploadUrl, prepared.formFields, file, onProgress);
  const completed = await waitForBadgeFont(hash);
  if (!completed.assetId || !completed.fontUrl) throw new Error("字体资源无效，请重试。");
  return { assetId: completed.assetId, url: completed.fontUrl };
}

function fontMimeType(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const byExtension: Record<string, string> = {
    ttf: "font/ttf",
    otf: "font/otf",
    woff: "font/woff",
    woff2: "font/woff2",
  };
  return byExtension[extension || ""] || "";
}

async function sha256(content: Uint8Array) {
  if (!globalThis.crypto?.subtle) return bytesToHex(sha256Fallback(content));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", content.slice().buffer);
  return bytesToHex(new Uint8Array(digest));
}

async function postToObjectStorage(
  uploadUrl: string | undefined,
  fields: Record<string, string> | undefined,
  file: File,
  onProgress?: (progress: number) => void,
) {
  if (!uploadUrl || !fields) throw new Error("上传凭证无效，请重试。");
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("file", file, file.name);
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", uploadUrl);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener("load", () =>
      request.status >= 200 && request.status < 300 ? resolve() : reject(new Error("图片直传失败，请重试。")),
    );
    request.addEventListener("error", () => reject(new Error("图片直传失败，请重试。")));
    request.send(form);
  });
}

async function waitForBadgeImage(hash: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await bbsClient.asset.completeBadgeImageUpload({ completeBadgeImageUploadReq: { hash } });
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => window.setTimeout(resolve, Math.min(250 * 2 ** attempt, 2_000)));
    }
  }
  throw lastError || new Error("图片处理超时，请稍后重试。");
}

async function waitForBadgeFont(hash: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await bbsClient.asset.completeBadgeFontUpload({ completeBadgeFontUploadReq: { hash } });
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => window.setTimeout(resolve, Math.min(250 * 2 ** attempt, 2_000)));
    }
  }
  throw lastError || new Error("字体处理超时，请稍后重试。");
}
