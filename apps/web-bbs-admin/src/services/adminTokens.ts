export interface AdminTokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
  sessionExpiresAt?: string;
}

const refreshStorageKey = "treble:bbs-admin:refresh-token:v1";
let accessToken: string | undefined;

function isBrowser() {
  return typeof window !== "undefined";
}

export function setAdminTokens(tokens: AdminTokenPair) {
  if (!isBrowser()) return;
  accessToken = tokens.accessToken;
  window.sessionStorage.setItem(refreshStorageKey, JSON.stringify(tokens));
}

export function getAdminAccessToken() {
  return accessToken;
}

export function getAdminRefreshToken() {
  if (!isBrowser()) return undefined;
  try {
    const raw = window.sessionStorage.getItem(refreshStorageKey);
    if (!raw) return undefined;
    const token = JSON.parse(raw) as Partial<AdminTokenPair>;
    return typeof token.refreshToken === "string" ? token : undefined;
  } catch {
    return undefined;
  }
}

export function clearAdminTokens() {
  accessToken = undefined;
  if (isBrowser()) window.sessionStorage.removeItem(refreshStorageKey);
}
