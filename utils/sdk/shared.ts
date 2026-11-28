import { Configuration, type FetchAPI, type Middleware } from "@bass/bbs-sdk-fetch/runtime";
import { getBbsAccessToken } from "@/services/bbsTokens";

const bffRequestTimeoutMs = 3_000;
const retryableBffStatuses = new Set([502, 503, 504]);

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: number | string,
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isAbsoluteUrl(url: string) {
  return /^https?:\/\//i.test(url);
}

export function createClientIdentifier() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function toBbsProxyUrl(url: string, basePath: string) {
  const normalizedBasePath = basePath.replace(/\/$/, "");
  const parsedUrl = isAbsoluteUrl(url) ? new URL(url) : undefined;
  const path = parsedUrl ? `${parsedUrl.pathname}${parsedUrl.search}` : url;

  if (path === normalizedBasePath || path.startsWith(`${normalizedBasePath}/`)) {
    return path;
  }

  return `${normalizedBasePath}/${path.replace(/^\//, "")}`;
}

export function toBffUrl(url: string, proxyPath: string, bffUrl: string) {
  const normalizedProxyPath = proxyPath.replace(/\/$/, "");
  const parsedUrl = isAbsoluteUrl(url) ? new URL(url) : undefined;
  const requestPath = parsedUrl ? `${parsedUrl.pathname}${parsedUrl.search}` : url;
  const bffPath = requestPath.startsWith(normalizedProxyPath)
    ? requestPath.slice(normalizedProxyPath.length) || "/"
    : requestPath;

  return new URL(bffPath.replace(/^\//, ""), `${bffUrl.replace(/\/$/, "")}/`).toString();
}

async function fetchSsrBff(url: string, createInit: () => RequestInit) {
  try {
    const response = await fetch(url, createInit());
    if (!retryableBffStatuses.has(response.status)) return response;
    await response.body?.cancel();
  } catch {
    // A cold connection or a just-recovered BFF should not make a public page
    // appear missing. SSR only uses this fetcher for page reads.
  }

  return fetch(url, createInit());
}

export function createSdkFetch(options: { proxyPath: string }): FetchAPI {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (import.meta.env.SSR) {
      const { bffUrl } = await import("./server");
      const headers = new Headers(init?.headers);
      headers.set("x-request-id", createClientIdentifier());
      return fetchSsrBff(toBffUrl(url, options.proxyPath, bffUrl), () => ({
        ...init,
        headers,
        signal: AbortSignal.timeout(bffRequestTimeoutMs),
      }));
    }

    const proxyUrl = toBbsProxyUrl(url, options.proxyPath);
    const headers = new Headers(init?.headers);
    headers.set("x-request-id", createClientIdentifier());
    const path = new URL(proxyUrl, window.location.origin).pathname;
    const isAnonymousAuthEndpoint = [
      "/v1/user/auth/login",
      "/v1/user/auth/refresh-token",
      "/v1/user/auth/register",
      "/v1/user/auth/register-availability",
      "/v1/user/auth/password-reset/start",
      "/v1/user/auth/password-reset/complete",
    ].some((endpoint) => path.endsWith(endpoint));
    const accessToken = isAnonymousAuthEndpoint ? undefined : await getBbsAccessToken();
    if (accessToken) {
      headers.set("authorization", `Bearer ${accessToken}`);
    }
    let response = await fetch(proxyUrl, {
      ...init,
      headers,
      credentials: "omit",
      cache: accessToken ? "no-store" : init?.cache,
    });
    if (response.status !== 401 || !accessToken) return response;

    const refreshedAccessToken = await getBbsAccessToken(true);
    if (!refreshedAccessToken) return response;
    await response.body?.cancel();
    headers.set("authorization", `Bearer ${refreshedAccessToken}`);
    response = await fetch(proxyUrl, { ...init, headers, credentials: "omit", cache: "no-store" });
    return response;
  };
}

export async function normalizeBusinessResponse(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (!response.ok) {
      throw new ApiError(response.statusText || "请求失败", response.status);
    }
    return response;
  }

  const json = await response.clone().json();
  if (!json || typeof json !== "object" || !("code" in json)) {
    if (!response.ok) {
      throw new ApiError(json?.message || response.statusText || "请求失败", response.status, json?.code, json);
    }
    return response;
  }

  const message = json.msg || json.message || "请求失败";
  if (json.code !== 200 && json.code !== 0) {
    throw new ApiError(message, response.status, json.code, json.data);
  }

  const headers = new Headers(response.headers);
  headers.set("content-type", "application/json");

  return new Response(JSON.stringify(json.data ?? {}), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const businessResponseMiddleware: Middleware = {
  post: async ({ response }) => normalizeBusinessResponse(response),
};

export function createSdkConfiguration(options: { basePath: string; fetchApi: FetchAPI; middleware?: Middleware[] }) {
  return new Configuration({
    basePath: options.basePath,
    fetchApi: options.fetchApi,
    middleware: options.middleware ?? [businessResponseMiddleware],
  });
}
