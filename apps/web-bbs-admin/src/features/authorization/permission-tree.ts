import type { Permission, PermissionBase } from "@/shared/types";

export interface PermissionTreeRow {
  permission: PermissionBase;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

export type PermissionCheckState = boolean | "indeterminate";

export function flattenPermissionTree(roots: Permission[], collapsedIDs: ReadonlySet<number> = new Set()): PermissionTreeRow[] {
  const rows: PermissionTreeRow[] = [];
  for (const root of roots) {
    const rootHasChildren = Boolean(root.children?.length);
    rows.push({ permission: root, depth: 0, hasChildren: rootHasChildren, expanded: !collapsedIDs.has(root.id) });
    if (collapsedIDs.has(root.id)) continue;
    for (const menu of root.children ?? []) {
      const menuHasChildren = Boolean(menu.children?.length);
      rows.push({ permission: menu, depth: 1, hasChildren: menuHasChildren, expanded: !collapsedIDs.has(menu.id) });
      if (collapsedIDs.has(menu.id)) continue;
      for (const button of menu.children ?? []) {
        rows.push({ permission: button, depth: 2, hasChildren: false, expanded: false });
      }
    }
  }
  return rows;
}

export function permissionTreeMatches(
  roots: Permission[],
  predicate: (permission: Permission) => boolean,
  collapsedIDs: ReadonlySet<number> = new Set(),
): PermissionTreeRow[] {
  const allRows = flattenPermissionTree(roots);
  const permissionsByID = new Map(allRows.map(({ permission }) => [permission.id, permission]));
  const matches = new Set(allRows.filter(({ permission }) => predicate(permission)).map(({ permission }) => permission.id));
  const included = new Set(matches);
  for (const { permission } of allRows) {
    if (!matches.has(permission.id)) continue;
    if (permission.parent_id !== undefined) included.add(permission.parent_id);
    const parent = permissionsByID.get(permission.parent_id ?? 0);
    if (parent?.parent_id !== undefined) included.add(parent.parent_id);
  }
  return allRows
    .filter(({ permission }) => {
      if (!included.has(permission.id)) return false;
      if (permission.parent_id !== undefined && collapsedIDs.has(permission.parent_id)) return false;
      const parent = permissionsByID.get(permission.parent_id ?? 0);
      return parent?.parent_id === undefined || !collapsedIDs.has(parent.parent_id);
    })
    .map((row) => ({ ...row, expanded: !collapsedIDs.has(row.permission.id) }));
}

export function permissionSubtreeIDs(roots: Permission[], permissionID: number): number[] {
  const result: number[] = [];
  const visit = (permission: Permission) => {
    result.push(permission.id);
    for (const child of permission.children ?? []) visit(child);
  };
  const find = (permissions: Permission[]): Permission | undefined => {
    for (const permission of permissions) {
      if (permission.id === permissionID) return permission;
      const child = find(permission.children ?? []);
      if (child) return child;
    }
    return undefined;
  };
  const permission = find(roots);
  if (permission) visit(permission);
  return result;
}

export function permissionCheckState(
  roots: Permission[],
  permissionID: number,
  selectedIDs: ReadonlySet<number>,
): PermissionCheckState {
  const ids = permissionSubtreeIDs(roots, permissionID);
  const selectedCount = ids.filter((id) => selectedIDs.has(id)).length;
  if (selectedCount === 0) return false;
  return selectedCount === ids.length ? true : "indeterminate";
}

export function togglePermissionSubtree(
  roots: Permission[],
  selectedIDs: Iterable<number>,
  permissionID: number,
  checked: boolean,
  canSelect: (permission: PermissionBase) => boolean = () => true,
): number[] {
  const next = new Set(selectedIDs);
  const subtreeIDs = new Set(permissionSubtreeIDs(roots, permissionID));
  if (checked) {
    const permissions = new Map(flattenPermissionTree(roots).map(({ permission }) => [permission.id, permission]));
    for (const id of subtreeIDs) {
      const permission = permissions.get(id);
      if (permission && canSelect(permission)) next.add(id);
    }
  } else {
    for (const id of subtreeIDs) next.delete(id);
  }
  return [...next];
}
