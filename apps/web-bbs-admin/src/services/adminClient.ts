import { clearAdminTokens, getAdminAccessToken } from "./adminTokens";

const apiPrefix = import.meta.env.VITE_BBS_ADMIN_API_PREFIX || "/api/bbs-admin";

export class AdminApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "AdminApiError";
  }
}

export async function adminRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const accessToken = getAdminAccessToken();
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);
  headers.set("x-request-id", crypto.randomUUID());

  const response = await fetch(`${apiPrefix}${path}`, {
    ...init,
    headers,
    credentials: "omit",
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) clearAdminTokens();
  if (!response.ok) throw new AdminApiError(response.statusText || "管理请求失败", response.status);
  return response;
}
