import type {
  AccountRole as SdkAccountRole,
  Api as SdkApi,
  PageResp,
  Permission as SdkPermission,
  RbacAccount as SdkAccount,
  Role as SdkRole,
} from '@bass/bff_bbs_admin-sdk-fetch/models';
import { adminSdk, adminSdkFetch } from './admin-sdk';
import type {
  Account,
  AccountRole,
  Api,
  BusinessConfiguration,
  PageResult,
  Permission,
  LoginRealm,
  Principal,
  Role,
  TokenPair,
} from '@/shared/types';
import { LOGIN_REALM } from '@/shared/types';

type PageResponse<T> = { rows?: T[]; page?: PageResp };

function pageRequest(query: { page: number; size: number }) {
  return { page: String(query.page), size: String(query.size) };
}

function pageResult<TSource, TResult>(result: PageResponse<TSource>, map: (row: TSource) => TResult): PageResult<TResult> {
  return {
    rows: (result.rows ?? []).map(map),
    page: {
      total: Number(result.page?.total ?? 0),
      page: Number(result.page?.page ?? 1),
      size: Number(result.page?.size ?? 0),
    },
  };
}

function mapAccountReference(account?: { id?: string; name?: string; nickname?: string }) {
  return account
    ? {
        id: Number(account.id ?? 0),
        name: account.name ?? '',
        ...(account.nickname ? { nickname: account.nickname } : {}),
      }
    : undefined;
}

function mapRole(role: SdkRole): Role {
  return {
    id: Number(role.id ?? 0),
    realm: role.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    name: role.name ?? '',
    description: role.description ?? '',
    enabled: role.enabled ?? false,
    permission_ids: role.permissionIds?.map(Number),
    created_by: mapAccountReference(role.createdBy),
    updated_by: mapAccountReference(role.updatedBy),
  };
}

function mapPermission(permission: SdkPermission): Permission {
  return {
    id: Number(permission.id ?? 0),
    realm: permission.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    description: permission.description,
    type: (permission.type ?? 'menu') as Permission['type'],
    parent_id: permission.parentId ? Number(permission.parentId) : undefined,
    route: permission.route ?? '',
    icon: permission.icon,
    sort: permission.sort ?? 0,
    enabled: permission.enabled ?? false,
    api_ids: permission.apiIds?.map(Number),
    created_by: mapAccountReference(permission.createdBy),
    updated_by: mapAccountReference(permission.updatedBy),
    children: permission.children?.map(mapPermission),
  };
}

function mapApi(api: SdkApi): Api {
  return {
    id: Number(api.id ?? 0),
    realm: api.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    operation_code: api.operationCode ?? '',
    name: api.name ?? '',
    authorization_required: api.authorizationRequired ?? true,
    active: api.active ?? false,
  };
}

function mapAccount(account: SdkAccount): Account {
  return {
    id: Number(account.id ?? 0),
    name: account.name ?? '',
    nickname: account.nickname,
    email: account.email,
    phone: account.phone,
    avatar_asset_id: account.avatarAssetId ? Number(account.avatarAssetId) : undefined,
    status: account.status ?? 'ACCOUNT_STATUS_UNSPECIFIED',
    created_at: account.createdAt?.toISOString(),
  };
}

function mapAccountRole(assignment: SdkAccountRole): AccountRole {
  return {
    role: mapRole(assignment.role ?? {}),
    granted_by: mapAccountReference(assignment.grantedBy),
    expires_at: assignment.expiresAt?.toISOString(),
    created_at: assignment.createdAt?.toISOString(),
    updated_at: assignment.updatedAt?.toISOString(),
  };
}

class AdminApi {
  async login(account: string, password: string) {
    const tokens = await adminSdk.auth.login({
      loginReq: {
        type: 'LOGIN_TYPE_PASSWORD',
        passwordCredential: { account, password, code: '' },
      },
    });
    return this.tokenPair(tokens);
  }

  logout() {
    return adminSdk.auth.logout({ body: {} });
  }

  async principal(): Promise<Principal> {
    const result = await adminSdk.auth.getPrincipal({ body: {} });
    return {
      roles: (result.roles ?? []).map((role) => ({ id: Number(role.id ?? 0), name: role.name ?? '' })),
      permissions: (result.permissions ?? []).map((permission) => ({
        id: Number(permission.id ?? 0),
        type: (permission.type ?? 'menu') as Permission['type'],
        parent_id: permission.parentId ? Number(permission.parentId) : undefined,
        route: permission.route ?? '',
        icon: permission.icon,
        sort: permission.sort ?? 0,
      })),
    };
  }

  async businessConfiguration(): Promise<BusinessConfiguration> {
    const result = await adminSdk.systemConfiguration.getBusinessConfiguration({ body: {} });
    return {
      authorization: {
        root_account_name: result.authorization?.rootAccountName ?? '',
        root_role_name: result.authorization?.rootRoleName ?? '',
      },
    };
  }

  async currentAvatar() {
    const request = await adminSdk.auth.getCurrentAvatarRequestOpts();
    const prefix = import.meta.env.VITE_BBS_ADMIN_API_PREFIX || '/api/bbs-admin';
    const response = await adminSdkFetch(`${prefix}${request.path}`, {
      method: request.method,
      headers: request.headers,
    });
    if (!response.ok) throw new Error('加载管理账号头像失败。');
    return URL.createObjectURL(await response.blob());
  }

  async roles(query: { realm?: Role['realm']; name?: string; enabled?: boolean; page: number; size: number }) {
    const result = await adminSdk.roles.pageRoles({
      pageRolesReq: {
        page: pageRequest(query),
        realm: query.realm ?? LOGIN_REALM.BBS_ADMIN,
        name: query.name?.trim() || undefined,
        enabled: query.enabled,
      },
    });
    return pageResult(result, mapRole);
  }

  async upsertRole(payload: Pick<Role, 'id' | 'realm' | 'name' | 'description' | 'enabled'>) {
    const result = await adminSdk.roles.upsertRole({
      upsertRoleReq: {
        id: String(payload.id),
        realm: payload.realm,
        name: payload.name,
        description: payload.description,
        enabled: payload.enabled,
      },
    });
    return mapRole(result.row ?? {});
  }

  deleteRole(id: number, realm: LoginRealm = LOGIN_REALM.BBS_ADMIN) {
    return adminSdk.roles.deleteRole({ deleteRoleReq: { id: String(id), realm } });
  }

  async permissions(query: {
    realm?: Permission['realm'];
    route?: string;
    type?: Permission['type'];
    enabled?: boolean;
    page: number;
    size: number;
  }) {
    const result = await adminSdk.permissions.pagePermissions({
      pagePermissionsReq: {
        page: pageRequest(query),
        realm: query.realm ?? LOGIN_REALM.BBS_ADMIN,
        route: query.route?.trim() || undefined,
        type: query.type,
        enabled: query.enabled,
      },
    });
    return pageResult(result, mapPermission);
  }

  async permissionTree(realm: Permission["realm"]) {
    const pageSize = 1000;
    const firstPage = await this.permissions({ realm, page: 1, size: pageSize });
    const pageCount = Math.ceil(firstPage.page.total / pageSize);
    if (pageCount <= 1) return firstPage.rows;
    const remainingPages = await Promise.all(
      Array.from({ length: pageCount - 1 }, (_, index) =>
        this.permissions({ realm, page: index + 2, size: pageSize }),
      ),
    );
    return [...firstPage.rows, ...remainingPages.flatMap(({ rows }) => rows)];
  }

  async upsertPermission(payload: Permission) {
    const result = await adminSdk.permissions.upsertPermission({
      upsertPermissionReq: {
        id: String(payload.id),
        realm: payload.realm,
        description: payload.description,
        type: payload.type,
        parentId: payload.parent_id === undefined ? undefined : String(payload.parent_id),
        route: payload.route,
        icon: payload.icon,
        sort: payload.sort,
        enabled: payload.enabled,
        apiIds: payload.api_ids?.map(String),
      },
    });
    return mapPermission(result.row ?? {});
  }

  deletePermission(id: number, realm: LoginRealm = LOGIN_REALM.BBS_ADMIN) {
    return adminSdk.permissions.deletePermission({ deletePermissionReq: { id: String(id), realm } });
  }

  async apis(query: {
    realm?: Api['realm'];
    active?: boolean;
    authorizationRequired?: boolean;
    name?: string;
    operationCode?: string;
    page: number;
    size: number;
  }) {
    const result = await adminSdk.apis.pageAPIs({
      pageAPIsReq: {
        page: pageRequest(query),
        realm: query.realm ?? LOGIN_REALM.BBS_ADMIN,
        active: query.active,
        authorizationRequired: query.authorizationRequired,
        name: query.name,
        operationCode: query.operationCode,
      },
    });
    return pageResult(result, mapApi);
  }

  deleteApis(ids: number[], realm: LoginRealm = LOGIN_REALM.BBS_ADMIN) {
    return adminSdk.apis.deleteAPIs({ deleteAPIsReq: { realm, ids: ids.map(String) } });
  }

  async accountRoles(id: number, query: { realm?: Role['realm']; page: number; size: number }) {
    const result = await adminSdk.accounts.pageAccountRoles({
      pageAccountRolesReq: {
        userId: String(id),
        realm: query.realm ?? LOGIN_REALM.BBS_ADMIN,
        page: pageRequest(query),
      },
    });
    return pageResult(result, mapAccountRole);
  }

  async accounts(query: {
    id?: number;
    name?: string;
    nickname?: string;
    email?: string;
    phone?: string;
    status?: string;
    page: number;
    size: number;
  }) {
    const result = await adminSdk.accounts.pageAccounts({
      pageAccountsReq: {
        id: query.id === undefined ? undefined : String(query.id),
        name: query.name?.trim() || undefined,
        nickname: query.nickname?.trim() || undefined,
        email: query.email?.trim() || undefined,
        phone: query.phone?.trim() || undefined,
        status: (query.status || undefined) as 'ACCOUNT_STATUS_NORMAL' | 'ACCOUNT_STATUS_BANNED' | 'ACCOUNT_STATUS_CANCELLED' | 'ACCOUNT_STATUS_UNSPECIFIED' | undefined,
        page: pageRequest(query),
      },
    });
    return pageResult(result, mapAccount);
  }

  setAccountRoles(
    userID: number,
    assignments: Array<{ role_id: number; expires_at?: string }>,
    realm: LoginRealm = LOGIN_REALM.BBS_ADMIN,
  ) {
    return adminSdk.accounts.setAccountRoles({
      setAccountRolesReq: {
        userId: String(userID),
        realm,
        assignments: assignments.map((assignment) => ({
          roleId: String(assignment.role_id),
          expiresAt: assignment.expires_at ? new Date(assignment.expires_at) : undefined,
        })),
      },
    });
  }

  setRolePermissions(roleID: number, permissionIDs: number[], realm: LoginRealm = LOGIN_REALM.BBS_ADMIN) {
    return adminSdk.roles.setRolePermissions({
      setRolePermissionsReq: {
        roleId: String(roleID),
        realm,
        permissionIds: permissionIDs.map(String),
      },
    });
  }

  private tokenPair(tokens: {
    accessToken?: string;
    refreshToken?: string;
    accessTokenExpiresAt?: Date;
    refreshTokenExpiresAt?: Date;
    sessionExpiresAt?: Date;
  }): TokenPair {
    return {
      access_token: tokens.accessToken ?? '',
      refresh_token: tokens.refreshToken ?? '',
      access_token_expires_at: tokens.accessTokenExpiresAt?.toISOString(),
      refresh_token_expires_at: tokens.refreshTokenExpiresAt?.toISOString(),
      session_expires_at: tokens.sessionExpiresAt?.toISOString(),
    };
  }
}

export const adminApi = new AdminApi();
