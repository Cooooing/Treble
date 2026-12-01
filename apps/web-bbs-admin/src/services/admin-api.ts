import { tokenStore } from "./token-store";
import type { Account, Api, BusinessConfiguration, PageResult, Permission, Principal, Role, TokenPair } from "@/shared/types";

const prefix = import.meta.env.VITE_BBS_ADMIN_API_PREFIX || "/api/bbs-admin";
interface Envelope<T> {
  code: number;
  message?: string;
  data?: T;
}

class AdminApi {
  async login(account: string, password: string) {
    return this.request<TokenPair>(
      "/v1/admin/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ type: "LOGIN_TYPE_PASSWORD", password_credential: { account, password, code: "" } }),
      },
      false,
    );
  }
  logout() {
    return this.request<Record<string, never>>("/v1/admin/auth/logout", { method: "POST" });
  }
  principal() {
    return this.request<Principal>("/v1/admin/auth/principal", { method: "POST", body: "{}" });
  }
  businessConfiguration() {
    return this.request<BusinessConfiguration>("/v1/admin/system/configuration", { method: "POST", body: "{}" });
  }
  async currentAvatar() {
    const response = await this.binary("/v1/admin/auth/avatar");
    return URL.createObjectURL(await response.blob());
  }
  roles(query: { keyword?: string; page: number; size: number }) {
    return this.request<PageResult<Role>>("/v1/admin/rbac/roles/page", { method: "POST", body: JSON.stringify(this.pageBody(query)) });
  }
  async upsertRole(payload: Pick<Role, "id" | "name" | "description" | "enabled">) {
    return (await this.request<{ row: Role }>("/v1/admin/rbac/roles", { method: "POST", body: JSON.stringify(payload) })).row;
  }
  deleteRole(id: number) {
    return this.request<Record<string, never>>("/v1/admin/rbac/roles/delete", { method: "POST", body: JSON.stringify({ id }) });
  }
  permissions(query: { keyword?: string; type?: Permission["type"]; page: number; size: number }) {
    return this.request<PageResult<Permission>>("/v1/admin/rbac/permissions/page", {
      method: "POST",
      body: JSON.stringify({ ...this.pageBody(query), ...(query.type ? { type: query.type } : {}) }),
    });
  }
  async upsertPermission(payload: Permission) {
    return (await this.request<{ row: Permission }>("/v1/admin/rbac/permissions", { method: "POST", body: JSON.stringify(payload) })).row;
  }
  deletePermission(id: number) {
    return this.request<Record<string, never>>("/v1/admin/rbac/permissions/delete", { method: "POST", body: JSON.stringify({ id }) });
  }
  apis(query: { active?: boolean; authorizationRequired?: boolean; keyword?: string; page: number; size: number }) {
    return this.request<PageResult<Api>>("/v1/admin/rbac/apis/page", {
      method: "POST",
      body: JSON.stringify({
        ...this.pageBody(query),
        ...(query.authorizationRequired === undefined ? {} : { authorization_required: query.authorizationRequired }),
        ...(query.active === undefined ? {} : { active: query.active }),
      }),
    });
  }
  accountRoles(id: number, query: { page: number; size: number }) {
    return this.request<PageResult<Role>>("/v1/admin/rbac/accounts/roles/page", {
      method: "POST",
      body: JSON.stringify({ user_id: id, ...this.pageBody(query) }),
    });
  }
  accounts(query: { keyword: string; status: string; page: number; size: number }) {
    return this.request<PageResult<Account>>("/v1/admin/rbac/accounts/page", {
      method: "POST",
      body: JSON.stringify({
        ...this.pageBody(query),
        ...(query.status ? { status: query.status } : {}),
      }),
    });
  }
  grantRole(userID: number, roleID: number) {
    return this.request<Record<string, never>>("/v1/admin/rbac/user-roles/grant", {
      method: "POST",
      body: JSON.stringify({ user_id: userID, role_id: roleID }),
    });
  }
  revokeRole(userID: number, roleID: number) {
    return this.request<Record<string, never>>("/v1/admin/rbac/user-roles/revoke", {
      method: "POST",
      body: JSON.stringify({ user_id: userID, role_id: roleID }),
    });
  }
  setRolePermissions(roleID: number, permissionIDs: number[]) {
    return this.request<Record<string, never>>("/v1/admin/rbac/roles/permissions", {
      method: "POST",
      body: JSON.stringify({ role_id: roleID, permission_ids: permissionIDs }),
    });
  }
  async request<T>(path: string, init: RequestInit = {}, authenticated = true, retried = false): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("content-type", "application/json");
    if (authenticated) {
      const access = await tokenStore.accessTokenFor(() => this.refresh());
      if (access) headers.set("authorization", `Bearer ${access}`);
    }
    const response = await fetch(`${prefix}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      credentials: "omit",
    }).catch(() => {
      throw new Error("无法连接管理服务。");
    });
    if (response.status === 401 && authenticated && !retried) {
      const access = await tokenStore.accessTokenFor(() => this.refresh(), true);
      if (access) return this.request<T>(path, init, true, true);
    }
    const payload = (await response.json().catch(() => undefined)) as Envelope<T> | undefined;
    if (!response.ok || payload?.code !== 0 || payload.data === undefined) {
      if (response.status === 401) tokenStore.clear();
      throw new Error(payload?.message || "管理请求失败。");
    }
    return payload.data;
  }
  private async binary(path: string, retried = false): Promise<Response> {
    const headers = new Headers();
    const access = await tokenStore.accessTokenFor(() => this.refresh());
    if (access) headers.set("authorization", `Bearer ${access}`);
    const response = await fetch(`${prefix}${path}`, { headers, cache: "no-store", credentials: "omit" }).catch(() => {
      throw new Error("无法连接管理服务。");
    });
    if (response.status === 401 && !retried) {
      const refreshed = await tokenStore.accessTokenFor(() => this.refresh(), true);
      if (refreshed) return this.binary(path, true);
    }
    if (!response.ok) {
      if (response.status === 401) tokenStore.clear();
      throw new Error("加载管理账号头像失败。");
    }
    return response;
  }
  private async refresh() {
    const refreshToken = tokenStore.refreshToken();
    if (!refreshToken) return undefined;
    try {
      return await this.request<TokenPair>(
        "/v1/admin/auth/refresh-token",
        { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) },
        false,
      );
    } catch {
      return undefined;
    }
  }
  private pageBody(query: { keyword?: string; page: number; size: number }) {
    return {
      page: { page: query.page, size: query.size },
      ...(query.keyword ? { keyword: query.keyword } : {}),
    };
  }
}
export const adminApi = new AdminApi();
