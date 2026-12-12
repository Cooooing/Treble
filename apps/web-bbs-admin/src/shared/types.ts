import type {
  DelayedTask,
  DelayedTaskExecutionRecord,
  DelayedTaskVersion,
  ScheduledTask,
  ScheduledTaskExecutionRecord,
  ScheduledTaskVersion,
} from "@bass/bff_bbs_admin-sdk-fetch/models";

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  access_token_expires_at?: string;
  refresh_token_expires_at?: string;
  session_expires_at?: string;
}
export const LOGIN_REALM = {
  BBS: "LOGIN_REALM_BBS",
  BBS_ADMIN: "LOGIN_REALM_BBS_ADMIN",
} as const;
export type LoginRealm = (typeof LOGIN_REALM)[keyof typeof LOGIN_REALM];

export interface Role {
  id: number;
  realm: LoginRealm;
  name: string;
  description: string;
  enabled: boolean;
  permission_ids?: number[];
  created_by?: AccountReference;
  updated_by?: AccountReference;
}
export interface AccountReference { id: number; name: string; nickname?: string }
export interface PermissionBase {
  id: number;
  realm: LoginRealm;
  description?: string;
  type: "root_menu" | "menu" | "button";
  parent_id?: number;
  route: string;
  icon?: string;
  sort: number;
  enabled: boolean;
  api_ids?: number[];
  created_by?: AccountReference;
  updated_by?: AccountReference;
}
export interface Permission extends PermissionBase {
  children?: Permission[];
}
export interface Api {
  id: number;
  realm: LoginRealm;
  operation_code: string;
  name: string;
  authorization_required: boolean;
  active: boolean;
}
export interface Account {
  id: number;
  name: string;
  nickname?: string;
  email?: string;
  phone?: string;
  avatar_asset_id?: number;
  status: "ACCOUNT_STATUS_NORMAL" | "ACCOUNT_STATUS_BANNED" | "ACCOUNT_STATUS_CANCELLED" | "ACCOUNT_STATUS_UNSPECIFIED";
  created_at?: string;
}
export interface AccountRole { role: Role; granted_by?: AccountReference; expires_at?: string; created_at?: string; updated_at?: string }
export interface Principal {
  roles: Pick<Role, "id" | "name">[];
  permissions: Pick<Permission, "id" | "type" | "parent_id" | "route" | "icon" | "sort">[];
}
export interface PageResult<T> {
  rows: T[];
  page: {
    total: number;
    page: number;
    size: number;
  };
}
export type SchedulerTaskKind = "scheduled" | "delayed";
export type SchedulerTask = ScheduledTask | DelayedTask;
export type SchedulerTaskVersion = ScheduledTaskVersion | DelayedTaskVersion;
export type SchedulerExecutionRecord = ScheduledTaskExecutionRecord | DelayedTaskExecutionRecord;
export interface AuthorizationBusinessConfiguration {
  root_account_name: string;
  root_role_name: string;
}
export interface BusinessConfiguration {
  authorization: AuthorizationBusinessConfiguration;
}
