import type { TokenPair } from "@/shared/types";

interface StoredRefreshToken {
  refreshToken: string;
  refreshTokenExpiresAt?: string;
  sessionExpiresAt?: string;
}

class TokenStore {
  private readonly key = "bass:bbs-admin:refresh-token:v1";
  private accessToken?: string;
  private accessExpiresAt?: number;
  private refreshPromise?: Promise<string | undefined>;

  hasState() {
    return Boolean(this.accessToken || this.read());
  }
  set(tokens: TokenPair) {
    if (!tokens.access_token || !tokens.refresh_token) throw new Error("管理端登录响应缺少双 token。");
    this.accessToken = tokens.access_token;
    this.accessExpiresAt = this.timestamp(tokens.access_token_expires_at);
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
    localStorage.removeItem(this.key);
  }
  async accessTokenFor(refresh: () => Promise<TokenPair | undefined>, force = false) {
    if (!force && this.accessToken && (!this.accessExpiresAt || this.accessExpiresAt - Date.now() > 5_000))
      return this.accessToken;
    if (!this.read()) return undefined;
    this.refreshPromise ??= refresh()
      .then((tokens) => {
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
      if (!stored.refreshToken || (this.timestamp(stored.refreshTokenExpiresAt) || Infinity) <= Date.now())
        throw new Error();
      return stored;
    } catch {
      localStorage.removeItem(this.key);
      return undefined;
    }
  }
  private timestamp(value?: string) {
    const parsed = value ? Date.parse(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
export const tokenStore = new TokenStore();
