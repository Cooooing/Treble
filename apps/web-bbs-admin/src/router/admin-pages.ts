import type { RouteComponent } from "vue-router";
import { $t } from "@/locales";

/**
 * The front-end route catalog is intentionally independent of the permission
 * API. The API grants a menu route; this catalog decides whether a matching
 * local page module exists and can therefore be registered for the session.
 */
export interface AdminPageDefinition {
  path: string;
  name: string;
  componentName: string;
  titleKey: string;
  icon: string;
  component: RouteComponent | (() => Promise<RouteComponent>);
}

export const adminPages: AdminPageDefinition[] = [
  {
    path: "/home",
    name: "home",
    componentName: "HomePage",
    titleKey: "navigation.home",
    icon: "lucide:monitor",
    component: () => import("@/features/home/HomePage.vue"),
  },
  {
    path: "/notification",
    name: "notification",
    componentName: "NotificationTemplatePage",
    titleKey: "navigation.notification",
    icon: "lucide:bell-ring",
    component: () => import("@/features/notification/NotificationTemplatePage.vue"),
  },
  {
    path: "/notification/templates",
    name: "notification-templates",
    componentName: "NotificationTemplatePage",
    titleKey: "directory.notification.templates",
    icon: "lucide:file-text",
    component: () => import("@/features/notification/NotificationTemplatePage.vue"),
  },
  {
    path: "/notification/rules",
    name: "notification-rules",
    componentName: "NotificationRulesPage",
    titleKey: "directory.notification.rules",
    icon: "lucide:sliders-horizontal",
    component: () => import("@/features/notification/NotificationRulesPage.vue"),
  },
  {
    path: "/notification/announcements",
    name: "notification-announcements",
    componentName: "NotificationAnnouncementsPage",
    titleKey: "directory.notification.announcements",
    icon: "lucide:megaphone",
    component: () => import("@/features/notification/NotificationAnnouncementsPage.vue"),
  },
  {
    path: "/notification/deliveries",
    name: "notification-deliveries",
    componentName: "NotificationDeliveriesPage",
    titleKey: "directory.notification.deliveries",
    icon: "lucide:send",
    component: () => import("@/features/notification/NotificationDeliveriesPage.vue"),
  },
  {
    path: "/scheduler",
    name: "scheduler",
    componentName: "ScheduledTasksPage",
    titleKey: "navigation.scheduler",
    icon: "lucide:timer",
    component: () => import("@/features/scheduler/ScheduledTasksPage.vue"),
  },
  {
    path: "/scheduler/scheduled-tasks",
    name: "scheduler-scheduled-tasks",
    componentName: "ScheduledTasksPage",
    titleKey: "directory.scheduler.scheduledConfig",
    icon: "lucide:clock-3",
    component: () => import("@/features/scheduler/ScheduledTasksPage.vue"),
  },
  {
    path: "/scheduler/scheduled-task-records",
    name: "scheduler-scheduled-task-records",
    componentName: "ScheduledTaskRecordsPage",
    titleKey: "directory.scheduler.scheduledRecords",
    icon: "lucide:history",
    component: () => import("@/features/scheduler/ScheduledTaskRecordsPage.vue"),
  },
  {
    path: "/scheduler/delayed-tasks",
    name: "scheduler-delayed-tasks",
    componentName: "DelayedTasksPage",
    titleKey: "directory.scheduler.delayedConfig",
    icon: "lucide:calendar-clock",
    component: () => import("@/features/scheduler/DelayedTasksPage.vue"),
  },
  {
    path: "/scheduler/delayed-task-records",
    name: "scheduler-delayed-task-records",
    componentName: "DelayedTaskRecordsPage",
    titleKey: "directory.scheduler.delayedRecords",
    icon: "lucide:history",
    component: () => import("@/features/scheduler/DelayedTaskRecordsPage.vue"),
  },
  {
    path: "/authorization/accounts",
    name: "accounts",
    componentName: "AccountsPage",
    titleKey: "navigation.accounts",
    icon: "lucide:users",
    component: () => import("@/features/authorization/AccountsPage.vue"),
  },
  {
    path: "/authorization/roles",
    name: "roles",
    componentName: "RolesPage",
    titleKey: "navigation.roles",
    icon: "lucide:shield-check",
    component: () => import("@/features/authorization/RolesPage.vue"),
  },
  {
    path: "/authorization/permissions",
    name: "permissions",
    componentName: "PermissionsPage",
    titleKey: "navigation.permissions",
    icon: "lucide:panel-top",
    component: () => import("@/features/authorization/PermissionsPage.vue"),
  },
  {
    path: "/authorization/apis",
    name: "apis",
    componentName: "ApisPage",
    titleKey: "navigation.apis",
    icon: "lucide:braces",
    component: () => import("@/features/authorization/ApisPage.vue"),
  },
];

export const adminPageByPath = new Map(adminPages.map((page) => [page.path, page]));

const permissionTitleKeys: Record<string, string> = {
  "/authorization": "navigation.authorization",
};

export function adminPermissionTitle(route: string) {
  const titleKey = adminPageByPath.get(route)?.titleKey || permissionTitleKeys[route];
  return titleKey ? $t(titleKey) : route;
}
