import { createRouter, createWebHistory } from "vue-router";
import LoginPage from "@/features/auth/LoginPage.vue";
import { useAuthStore } from "@/stores/auth";
import { useNavigationStore } from "@/stores/navigation";
import { $t } from "@/locales";
import { adminPageByPath } from "./admin-pages";
const removeAdminRoutes: (() => void)[] = [];
let adminRouteSignature = "";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", name: "login", component: LoginPage, meta: { public: true } },
    { path: "/", name: "admin", component: () => import("@/layouts/AdminLayout.vue") },
    { path: "/:pathMatch(.*)*", name: "not-found", component: () => import("@/layouts/AdminLayout.vue") },
  ],
});

/**
 * Mirrors SoybeanAdmin's dynamic route initialization. Only the known local
 * page modules are registerable; the principal menu determines which of them
 * become real Vue routes in this browser session.
 */
function ensureAdminRoutes() {
  const navigation = useNavigationStore();
  const authorizedPaths = navigation.items.map((item) => item.path).filter((path) => adminPageByPath.has(path));
  const signature = authorizedPaths.join("|");
  if (signature === adminRouteSignature) return;

  resetAdminRoutes();
  authorizedPaths.forEach((path) => {
    const page = adminPageByPath.get(path);
    if (!page) return;
    removeAdminRoutes.push(
      router.addRoute("admin", {
        path: page.path.slice(1),
        name: page.name,
        component: page.component,
        meta: { titleKey: page.titleKey },
      }),
    );
  });
  adminRouteSignature = signature;
}

export function resetAdminRoutes() {
  removeAdminRoutes.splice(0).forEach((remove) => remove());
  adminRouteSignature = "";
}

router.beforeEach(async (to) => {
  if (to.meta.public) return true;

  const auth = useAuthStore();
  if (!(await auth.restore())) {
    resetAdminRoutes();
    return { name: "login", query: { redirect: to.fullPath } };
  }

  ensureAdminRoutes();
  const navigation = useNavigationStore();
  if (to.name === "admin") return navigation.home;
  if (to.path === "/scheduler") return "/scheduler/scheduled-tasks";

  const isAuthorizedPath = navigation.items.some((item) => item.path === to.path);
  if (!isAuthorizedPath) return navigation.home;

  // The first direct visit is initially matched by the catch-all route. Once
  // the permission-driven route is registered, retry the original location.
  if (to.name === "not-found") return to.fullPath;
  return true;
});

router.afterEach((to) => {
  const titleKey = to.meta.titleKey;
  const appTitle = $t("app.title");
  const title = typeof titleKey === "string" ? $t(titleKey) : appTitle;
  document.title = title === appTitle ? title : `${title} · ${appTitle}`;
});
