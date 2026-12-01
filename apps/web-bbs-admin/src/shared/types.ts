export interface TokenPair {
  access_token: string;
  refresh_token: string;
  access_token_expires_at?: string;
  refresh_token_expires_at?: string;
  session_expires_at?: string;
}
export interface Role {
  id: number;
  name: string;
  description: string;
  enabled: boolean;
  permission_ids?: number[];
}
export interface Permission {
  id: number;
  code: string;
  name: string;
  type: "root_menu" | "menu" | "button";
  parent_id?: number;
  route?: string;
  icon?: string;
  sort: number;
  enabled: boolean;
  api_ids?: number[];
}
export interface Api {
  id: number;
  operation_code: string;
  name: string;
  authorization_required: boolean;
  active: boolean;
}
export interface Account {
  id: number;
  name: string;
  nickname?: string;
  status: "ACCOUNT_STATUS_NORMAL" | "ACCOUNT_STATUS_BANNED" | "ACCOUNT_STATUS_CANCELLED" | "ACCOUNT_STATUS_UNSPECIFIED";
  created_at?: string;
}
export interface Principal {
  roles: Pick<Role, "id" | "name">[];
  permissions: Pick<Permission, "id" | "code" | "name" | "type" | "parent_id" | "route" | "icon" | "sort">[];
}
export interface PageResult<T> {
  rows: T[];
  page: {
    total: number;
    page: number;
    size: number;
  };
}
export interface AuthorizationBusinessConfiguration {
  root_account_name: string;
  root_role_name: string;
}
export interface BusinessConfiguration {
  authorization: AuthorizationBusinessConfiguration;
}
