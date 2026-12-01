import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { $t, i18n } from "@/locales";
import { adminPageByPath, adminPages } from "@/router/admin-pages";
import type { Principal } from "@/shared/types";
import { useAuthStore } from "./auth";

export interface NavigationItem {
  path: string;
  name: string;
  title: string;
  icon: string;
}

/**
 * Client equivalent of SoybeanAdmin's global menu item. The permission service
 * only supplies the tree source; every layout consumes this stable shape.
 */
export interface NavigationNode {
  id: number;
  key: string;
  code: string;
  title: string;
  icon: string;
  type: "root_menu" | "menu";
  path?: string;
  sort: number;
  children: NavigationNode[];
}

type PrincipalPermission = Principal["permissions"][number];

function compareNodes(left: NavigationNode, right: NavigationNode) {
  return left.sort - right.sort || left.id - right.id;
}

function sortTree(nodes: NavigationNode[]) {
  nodes.sort(compareNodes);
  nodes.forEach((node) => sortTree(node.children));
}

function buildMenuTree(permissions: PrincipalPermission[]): NavigationNode[] {
  const nodes = new Map<number, NavigationNode>();
  const parentIDs = new Map<number, number | undefined>();

  permissions.forEach((permission) => {
    if (permission.type === "button") return;

    const page = permission.route ? adminPageByPath.get(permission.route) : undefined;
    nodes.set(permission.id, {
      id: permission.id,
      key: `permission:${permission.id}`,
      code: permission.code,
      title: permission.name,
      icon: permission.icon || page?.icon || "lucide:folder",
      type: permission.type,
      path: page?.path,
      sort: permission.sort,
      children: [],
    });
    parentIDs.set(permission.id, permission.parent_id);
  });

  const roots: NavigationNode[] = [];
  nodes.forEach((node) => {
    const parentID = parentIDs.get(node.id);
    const parent = parentID === undefined ? undefined : nodes.get(parentID);
    if (parent) {
      parent.children.push(node);
    } else if (node.type === "root_menu") {
      roots.push(node);
    }
  });

  sortTree(roots);
  return roots;
}

function fallbackRootMenu(): NavigationNode[] {
  return [
    {
      id: -1,
      key: "fallback:authorization",
      code: "authorization",
      title: $t("navigation.authorization"),
      icon: "lucide:shield-keyhole",
      type: "root_menu",
      sort: 0,
      children: adminPages.slice(1).map((page, index) => ({
        id: -(index + 2),
        key: `fallback:${page.name}`,
        code: page.name,
        title: $t(page.titleKey),
        icon: page.icon,
        type: "menu" as const,
        path: page.path,
        sort: index,
        children: [],
      })),
    },
  ];
}

function flattenRoutes(nodes: NavigationNode[]): NavigationItem[] {
  const result: NavigationItem[] = [];
  const visit = (entries: NavigationNode[]) =>
    entries.forEach((entry) => {
      if (entry.path)
        result.push({
          path: entry.path,
          name: adminPageByPath.get(entry.path)?.name || entry.code,
          title: entry.title,
          icon: entry.icon,
        });
      visit(entry.children);
    });
  visit(nodes);
  return result;
}

function findNodeByPath(nodes: NavigationNode[], path: string): NavigationNode | undefined {
  for (const node of nodes) {
    if (node.path === path) return node;
    const child = findNodeByPath(node.children, path);
    if (child) return child;
  }
  return undefined;
}

function findNodeByKey(nodes: NavigationNode[], key: string): NavigationNode | undefined {
  for (const node of nodes) {
    if (node.key === key) return node;
    const child = findNodeByKey(node.children, key);
    if (child) return child;
  }
  return undefined;
}

function findBreadcrumbs(nodes: NavigationNode[], path: string, ancestors: NavigationNode[] = []): NavigationNode[] {
  for (const node of nodes) {
    const next = [...ancestors, node];
    if (node.path === path) return next;
    const result = findBreadcrumbs(node.children, path, next);
    if (result.length) return result;
  }
  return [];
}

function findFirstPath(node: NavigationNode): string | undefined {
  for (const child of node.children) {
    const path = findFirstPath(child);
    if (path) return path;
  }
  return node.path;
}

export const useNavigationStore = defineStore("navigation", () => {
  const auth = useAuthStore();
  const activeRootKey = ref("home");
  const activeSecondKey = ref("");
  const homeNode = computed<NavigationNode>(() => ({
    id: -100,
    key: "home",
    code: "home",
    title: $t("navigation.home"),
    icon: "lucide:monitor",
    type: "root_menu",
    path: "/home",
    sort: -1,
    children: [],
  }));
  const menuTree = computed(() => {
    // `$t` does not establish a Vue dependency for this computed value.
    void i18n.global.locale.value;

    const permissions = auth.principal?.permissions || [];
    const hasRootRole = auth.principal?.roles.some(
      (role) => role.name === auth.businessConfiguration?.authorization.root_role_name,
    );
    const permissionTree = !permissions.length && hasRootRole ? fallbackRootMenu() : buildMenuTree(permissions);
    return [homeNode.value, ...permissionTree];
  });
  const homeItem = computed<NavigationItem>(() => ({
    path: homeNode.value.path!,
    name: homeNode.value.code,
    title: homeNode.value.title,
    icon: homeNode.value.icon,
  }));
  const items = computed(() => flattenRoutes(menuTree.value));
  const home = computed(() => homeNode.value.path!);
  const activeRoot = computed(() => findNodeByKey(menuTree.value, activeRootKey.value) || homeNode.value);
  const secondLevelMenus = computed(() => activeRoot.value.children);
  const activeSecond = computed(() => findNodeByKey(secondLevelMenus.value, activeSecondKey.value));
  const childLevelMenus = computed(() => activeSecond.value?.children || []);

  function nodeForPath(path: string) {
    return findNodeByPath(menuTree.value, path);
  }
  function breadcrumbsForPath(path: string) {
    return findBreadcrumbs(menuTree.value, path);
  }
  function itemsForPath(path: string) {
    const breadcrumbs = breadcrumbsForPath(path);
    return breadcrumbs.length ? flattenRoutes([breadcrumbs[0]]) : [homeItem.value];
  }
  function syncActiveMenus(path: string) {
    const breadcrumbs = breadcrumbsForPath(path);
    if (!breadcrumbs.length) return;
    activeRootKey.value = breadcrumbs[0].key;
    activeSecondKey.value = breadcrumbs[1]?.key || "";
  }
  function selectRoot(key: string) {
    activeRootKey.value = key;
    activeSecondKey.value = "";
  }
  function selectSecond(key: string) {
    activeSecondKey.value = key;
  }
  function firstPath(node: NavigationNode) {
    return findFirstPath(node);
  }

  return {
    items,
    home,
    homeItem,
    homeNode,
    menuTree,
    activeRoot,
    secondLevelMenus,
    activeSecond,
    childLevelMenus,
    nodeForPath,
    breadcrumbsForPath,
    itemsForPath,
    syncActiveMenus,
    selectRoot,
    selectSecond,
    firstPath,
  };
});
