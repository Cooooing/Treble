import type { LoginResp } from "@bass/bbs-sdk-fetch/models/LoginResp";
import {
  RefreshTokenRespFromJSON,
  type RefreshTokenResp,
} from "@bass/bbs-sdk-fetch/models/RefreshTokenResp";

type TokenResponse = LoginResp | RefreshTokenResp;
type TokenEvent = "login" | "refresh" | "logout";

interface PersistedRefreshToken {
  refreshToken: string;
  refreshTokenExpiresAt?: string;
  sessionExpiresAt?: string;
}

const refreshStorageKey = "treble:bbs:refresh-token";
const refreshLockStorageKey = "treble:bbs:refresh-lock";
const refreshEndpoint = "/api/bbs/v1/user/auth/refresh-token";
const refreshBeforeMs = 5_000;
const tokenListeners = new Set<(event: TokenEvent) => void>();

let accessToken: string | undefined;
let accessTokenExpiresAt: number | undefined;
let knownSessionExpiresAt: string | undefined;
let refreshPromise: Promise<string | undefined> | undefined;
let channel: BroadcastChannel | undefined;

function isBrowser() {
  return typeof window !== "undefined";
}

function toTimestamp(value: Date | string | undefined) {
  if (!value) return undefined;
  const timestamp = Date.parse(value instanceof Date ? value.toISOString() : value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function toISOString(value: Date | string | undefined) {
  const timestamp = toTimestamp(value);
  return timestamp ? new Date(timestamp).toISOString() : undefined;
}

function readRefreshToken(): PersistedRefreshToken | undefined {
  if (!isBrowser()) return undefined;
  try {
    const raw = window.localStorage.getItem(refreshStorageKey);
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof (parsed as PersistedRefreshToken).refreshToken !== "string") {
      window.localStorage.removeItem(refreshStorageKey);
      return undefined;
    }
    const token = parsed as PersistedRefreshToken;
    const expiresAt = toTimestamp(token.refreshTokenExpiresAt);
    const sessionExpiresAt = toTimestamp(token.sessionExpiresAt);
    if ((expiresAt && expiresAt <= Date.now()) || (sessionExpiresAt && sessionExpiresAt <= Date.now())) {
      window.localStorage.removeItem(refreshStorageKey);
      knownSessionExpiresAt = undefined;
      return undefined;
    }
    knownSessionExpiresAt = token.sessionExpiresAt;
    return token;
  } catch {
    knownSessionExpiresAt = undefined;
    return undefined;
  }
}

function writeRefreshToken(token: PersistedRefreshToken) {
  try {
    window.localStorage.setItem(refreshStorageKey, JSON.stringify(token));
  } catch {
    // Private browsing may reject storage writes. The current tab can still use
    // its in-memory access token, but it cannot restore a session in a new tab.
  }
}

function getChannel() {
  if (!isBrowser() || typeof BroadcastChannel === "undefined") return undefined;
  channel ??= new BroadcastChannel("treble:bbs-auth");
  channel.onmessage = (event: MessageEvent<TokenEvent>) => {
    if (event.data === "logout" || event.data === "login") {
      accessToken = undefined;
      accessTokenExpiresAt = undefined;
    }
    notify(event.data, false);
  };
  return channel;
}

function notify(event: TokenEvent, broadcast = true) {
  tokenListeners.forEach((listener) => listener(event));
  if (broadcast) getChannel()?.postMessage(event);
}

export function subscribeBbsTokenEvents(listener: (event: TokenEvent) => void) {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}

export function hasBbsRefreshToken() {
  return Boolean(readRefreshToken());
}

export function hasBbsTokenState() {
  return Boolean(accessToken || readRefreshToken());
}

export function setBbsTokens(response: TokenResponse, event: Extract<TokenEvent, "login" | "refresh"> = "login") {
  if (!isBrowser()) return;
  if (!response.accessToken || !response.refreshToken) {
    throw new Error("BBS 登录响应缺少双 token。");
  }
  accessToken = response.accessToken;
  accessTokenExpiresAt = toTimestamp(response.accessTokenExpiresAt);
  knownSessionExpiresAt = toISOString(response.sessionExpiresAt);
  writeRefreshToken({
    refreshToken: response.refreshToken,
    refreshTokenExpiresAt: toISOString(response.refreshTokenExpiresAt),
    sessionExpiresAt: toISOString(response.sessionExpiresAt),
  });
  notify(event);
}

export function clearBbsTokens() {
  if (!isBrowser()) return;
  accessToken = undefined;
  accessTokenExpiresAt = undefined;
  knownSessionExpiresAt = undefined;
  try {
    window.localStorage.removeItem(refreshStorageKey);
  } catch {
    // Storage can be unavailable in a restricted browser context.
  }
  notify("logout");
}

function hasUsableAccessToken() {
  return Boolean(accessToken && (!accessTokenExpiresAt || accessTokenExpiresAt - Date.now() > refreshBeforeMs));
}

async function refreshAccessToken() {
  const stored = readRefreshToken();
  if (!stored) return undefined;

  let response: Response;
  try {
    response = await fetch(refreshEndpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-request-id": globalThis.crypto?.randomUUID?.() || `${Date.now()}`,
      },
      body: JSON.stringify({ refresh_token: stored.refreshToken }),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    return undefined;
  }

  const envelope = (await response.json().catch(() => undefined)) as
    | { code?: number; msg?: string; message?: string; data?: unknown }
    | undefined;
  if (!response.ok || (envelope?.code !== 0 && envelope?.code !== 200) || !envelope.data) {
    if (response.status === 401 || response.status === 403) clearBbsTokens();
    return undefined;
  }

  try {
    // This request bypasses the SDK transport to avoid recursively refreshing
    // itself, so decode the BFF's snake_case response explicitly.
    setBbsTokens(RefreshTokenRespFromJSON(envelope.data), "refresh");
    return accessToken;
  } catch {
    clearBbsTokens();
    return undefined;
  }
}

async function withRefreshLock<T>(callback: () => Promise<T>) {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("treble:bbs:refresh", { mode: "exclusive" }, callback);
  }

  const lockId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  while (true) {
    try {
      const rawLock = window.localStorage.getItem(refreshLockStorageKey);
      const lock = rawLock ? (JSON.parse(rawLock) as { id?: string; expiresAt?: number }) : undefined;
      if (!lock?.expiresAt || lock.expiresAt <= Date.now()) {
        window.localStorage.setItem(
          refreshLockStorageKey,
          JSON.stringify({ id: lockId, expiresAt: Date.now() + 30_000 }),
        );
        const confirmed = JSON.parse(window.localStorage.getItem(refreshLockStorageKey) || "{}") as { id?: string };
        if (confirmed.id === lockId) {
          await new Promise((resolve) => window.setTimeout(resolve, 25));
          const rechecked = JSON.parse(window.localStorage.getItem(refreshLockStorageKey) || "{}") as { id?: string };
          if (rechecked.id !== lockId) continue;
          const renew = () => {
            const current = JSON.parse(window.localStorage.getItem(refreshLockStorageKey) || "{}") as { id?: string };
            if (current.id === lockId) {
              window.localStorage.setItem(
                refreshLockStorageKey,
                JSON.stringify({ id: lockId, expiresAt: Date.now() + 30_000 }),
              );
            }
          };
          const renewal = window.setInterval(renew, 10_000);
          try {
            return await callback();
          } finally {
            window.clearInterval(renewal);
            const current = JSON.parse(window.localStorage.getItem(refreshLockStorageKey) || "{}") as { id?: string };
            if (current.id === lockId) window.localStorage.removeItem(refreshLockStorageKey);
          }
        }
      }
    } catch {
      throw new Error("无法协调跨标签页的登录状态刷新。");
    }
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
}

export function getBbsAccessToken(forceRefresh = false) {
  if (!isBrowser()) return Promise.resolve(undefined);
  if (!forceRefresh && hasUsableAccessToken()) return Promise.resolve(accessToken);
  if (!hasBbsRefreshToken()) return Promise.resolve(undefined);

  refreshPromise ??= withRefreshLock(async () => {
    if (!forceRefresh && hasUsableAccessToken()) return accessToken;
    return refreshAccessToken();
  }).finally(() => {
    refreshPromise = undefined;
  });
  return refreshPromise;
}

if (isBrowser()) {
  window.addEventListener("storage", (event) => {
    if (event.key !== refreshStorageKey) return;
    if (!event.newValue) {
      accessToken = undefined;
      accessTokenExpiresAt = undefined;
      knownSessionExpiresAt = undefined;
      notify("logout", false);
      return;
    }

    const previousSessionExpiresAt = knownSessionExpiresAt;
    const stored = readRefreshToken();
    accessToken = undefined;
    accessTokenExpiresAt = undefined;
    notify(stored?.sessionExpiresAt !== previousSessionExpiresAt ? "login" : "refresh", false);
  });
}
