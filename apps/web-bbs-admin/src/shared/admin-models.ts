import type {
  Api as SdkApi,
  Permission as SdkPermission,
  RbacAccount as SdkAccount,
  Role as SdkRole,
} from "@bass/bff_bbs_admin-sdk-fetch/models";
import type { Account, Api, Permission, Role } from "./types";
import { LOGIN_REALM } from "./types";

export function mapAccountReference(account?: { id?: string; name?: string; nickname?: string }) {
  return account
    ? { id: Number(account.id ?? 0), name: account.name ?? "", ...(account.nickname ? { nickname: account.nickname } : {}) }
    : undefined;
}

export function mapRole(role: SdkRole): Role {
  return {
    id: Number(role.id ?? 0),
    realm: role.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    name: role.name ?? "",
    description: role.description ?? "",
    enabled: role.enabled ?? false,
    permission_ids: role.permissionIds?.map(Number),
    created_by: mapAccountReference(role.createdBy),
    updated_by: mapAccountReference(role.updatedBy),
  };
}

export function mapPermission(permission: SdkPermission): Permission {
  return {
    id: Number(permission.id ?? 0),
    realm: permission.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    description: permission.description,
    type: (permission.type ?? "menu") as Permission["type"],
    parent_id: permission.parentId ? Number(permission.parentId) : undefined,
    route: permission.route ?? "",
    icon: permission.icon,
    sort: permission.sort ?? 0,
    enabled: permission.enabled ?? false,
    api_ids: permission.apiIds?.map(Number),
    created_by: mapAccountReference(permission.createdBy),
    updated_by: mapAccountReference(permission.updatedBy),
    children: permission.children?.map(mapPermission),
  };
}

export function mapApi(api: SdkApi): Api {
  return {
    id: Number(api.id ?? 0),
    realm: api.realm === LOGIN_REALM.BBS ? LOGIN_REALM.BBS : LOGIN_REALM.BBS_ADMIN,
    operation_code: api.operationCode ?? "",
    name: api.name ?? "",
    authorization_required: api.authorizationRequired ?? true,
    active: api.active ?? false,
  };
}

export function mapAccount(account: SdkAccount): Account {
  return {
    id: Number(account.id ?? 0),
    name: account.name ?? "",
    nickname: account.nickname,
    email: account.email,
    phone: account.phone,
    avatar_asset_id: account.avatarAssetId ? Number(account.avatarAssetId) : undefined,
    status: account.status ?? "ACCOUNT_STATUS_UNSPECIFIED",
    created_at: account.createdAt?.toISOString(),
  };
}

