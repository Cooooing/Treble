import type { TokenPair } from "@/shared/types";

interface StoredRefreshToken {
  refreshToken: string;
  refreshTokenExpiresAt?: string;
  sessionExpiresAt?: string;
}

type TokenStoreEvent = "logout" | "updated" | "refreshed";

class TokenStore {
  private readonly key = "bass:bbs-admin:refresh-token";
  private readonly refreshLockKey = "bass:bbs-admin:refresh-lock";
  private accessToken?: string;
  private accessExpiresAt?: number;
  private refreshPromise?: Promise<string | undefined>;
  private readonly listeners = new Set<(event: TokenStoreEvent) => void>();
  private knownSessionExpiresAt?: string;

  constructor() {
    if (typeof window === "undefined") return;
    window.addEventListener("storage", (event) => {
      if (event.key !== this.key && event.key !== null) return;
      this.accessToken = undefined;
      this.accessExpiresAt = undefined;
      const previousSessionExpiresAt = this.knownSessionExpiresAt;
      const stored = event.newValue ? this.read() : undefined;
      this.knownSessionExpiresAt = stored?.sessionExpiresAt;
      this.emit(stored ? (stored.sessionExpiresAt !== previousSessionExpiresAt ? "updated" : "refreshed") : "logout");
    });
  }

  subscribe(listener: (event: TokenStoreEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: TokenStoreEvent) {
    this.listeners.forEach((listener) => listener(event));
  }

  hasState() {
    return Boolean(this.accessToken || this.read());
  }
  set(tokens: TokenPair) {
    if (!tokens.access_token || !tokens.refresh_token) throw new Error("管理端登录响应缺少双 token。");
    this.accessToken = tokens.access_token;
    this.accessExpiresAt = this.timestamp(tokens.access_token_expires_at);
    this.knownSessionExpiresAt = tokens.session_expires_at;
    localStorage.setItem(
      this.key,
      JSON.stringify({
        refreshToken: tokens.refresh_token,
        refreshTokenExpiresAt: tokens.refresh_token_expires_at,
        sessionExpiresAt: tokens.session_expires_at,
      }),
    );
  }
  clear() {
    this.accessToken = undefined;
    this.accessExpiresAt = undefined;
    this.knownSessionExpiresAt = undefined;
    localStorage.removeItem(this.key);
    this.emit("logout");
  }
  async accessTokenFor(refresh: () => Promise<TokenPair | undefined>, force = false) {
    if (!force && this.accessToken && (!this.accessExpiresAt || this.accessExpiresAt - Date.now() > 5_000))
      return this.accessToken;
    if (!this.read()) return undefined;
    this.refreshPromise ??= this.withRefreshLock(async () => {
      if (!force && this.accessToken && (!this.accessExpiresAt || this.accessExpiresAt - Date.now() > 5_000))
        return this.accessToken;
      if (!this.read()) return undefined;
      const tokens = await refresh();
      if (tokens) this.set(tokens);
      else this.clear();
      return this.accessToken;
    })
      .finally(() => {
        this.refreshPromise = undefined;
      });
    return this.refreshPromise;
  }
  refreshToken() {
    return this.read()?.refreshToken;
  }
  private read(): StoredRefreshToken | undefined {
    try {
      const stored = JSON.parse(localStorage.getItem(this.key) || "") as StoredRefreshToken;
      if (
        !stored.refreshToken ||
        (this.timestamp(stored.refreshTokenExpiresAt) || Infinity) <= Date.now() ||
        (this.timestamp(stored.sessionExpiresAt) || Infinity) <= Date.now()
      )
        throw new Error();
      this.knownSessionExpiresAt = stored.sessionExpiresAt;
      return stored;
    } catch {
      this.knownSessionExpiresAt = undefined;
      localStorage.removeItem(this.key);
      return undefined;
    }
  }
  private timestamp(value?: string) {
    const parsed = value ? Date.parse(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private async withRefreshLock<T>(callback: () => Promise<T>): Promise<T> {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return navigator.locks.request("bass:bbs-admin:refresh", { mode: "exclusive" }, callback);
    }

    const lockId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    while (true) {
      let callbackStarted = false;
      try {
        const rawLock = localStorage.getItem(this.refreshLockKey);
        const lock = rawLock ? (JSON.parse(rawLock) as { id?: string; expiresAt?: number }) : undefined;
        if (!lock?.expiresAt || lock.expiresAt <= Date.now()) {
          localStorage.setItem(this.refreshLockKey, JSON.stringify({ id: lockId, expiresAt: Date.now() + 30_000 }));
          const confirmed = JSON.parse(localStorage.getItem(this.refreshLockKey) || "{}") as { id?: string };
          if (confirmed.id === lockId) {
            await new Promise((resolve) => window.setTimeout(resolve, 25));
            const rechecked = JSON.parse(localStorage.getItem(this.refreshLockKey) || "{}") as { id?: string };
            if (rechecked.id !== lockId) continue;
            const renew = () => {
              const current = JSON.parse(localStorage.getItem(this.refreshLockKey) || "{}") as { id?: string };
              if (current.id === lockId) {
                localStorage.setItem(this.refreshLockKey, JSON.stringify({ id: lockId, expiresAt: Date.now() + 30_000 }));
              }
            };
            const renewal = window.setInterval(renew, 10_000);
            try {
              callbackStarted = true;
              return await callback();
            } finally {
              window.clearInterval(renewal);
              const current = JSON.parse(localStorage.getItem(this.refreshLockKey) || "{}") as { id?: string };
              if (current.id === lockId) localStorage.removeItem(this.refreshLockKey);
            }
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      } catch (error) {
        if (callbackStarted) throw error;
        throw new Error("无法协调跨标签页的登录状态刷新。");
      }
    }
  }
}
export const tokenStore = new TokenStore();
