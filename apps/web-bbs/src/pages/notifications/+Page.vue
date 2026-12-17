<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, toRefs, watch } from "vue";
import { pageRequest } from "@/utils/page";
import { useData } from "vike-vue/useData";
import {
  RespNotificationNotificationTypeEnum,
  type RespNotification,
} from "@bass/bbs-sdk-fetch/models/RespNotification";
import { message } from "@/components/feedback/message";
import { notifyNotificationRead } from "@/services/notificationState";
import { fromNow } from "@/utils/date";
import { bbsClient } from "@/utils/sdk";
import EmptyState from "@/components/feedback/EmptyState.vue";
import ErrorState from "@/components/feedback/ErrorState.vue";
import MarkdownRenderer from "@/components/content/MarkdownRenderer.vue";
import type { Data } from "./+data.client";

const { rows, error } = toRefs(useData<Data>());
const notifications = ref<RespNotification[]>(rows.value || []);
const marking = ref(false);
const refreshing = ref(false);

async function refreshNotifications() {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    const response = await bbsClient.notification.listNotifications({ listNotificationsReq: { page: pageRequest(1, 30) } });
    notifications.value = response.rows || [];
    await markUnreadNotifications();
  } catch (cause) {
    message.error(cause instanceof Error ? cause.message : "通知刷新失败，请稍后重试。");
  } finally {
    refreshing.value = false;
  }
}

function handleNotificationReceived() {
  void refreshNotifications();
}

async function markUnreadNotifications() {
  const unreadIds = notifications.value.flatMap((notification) =>
    notification.id && !notification.readAt ? [notification.id] : [],
  );
  if (!unreadIds.length) return;

  marking.value = true;
  try {
    await bbsClient.notification.markReadNotification({ markReadNotificationReq: { ids: unreadIds } });
    notifications.value = notifications.value.map((notification) => ({
      ...notification,
      readAt: notification.readAt || new Date(),
    }));
    notifyNotificationRead();
  } catch (cause) {
    message.error(cause instanceof Error ? cause.message : "通知状态更新失败，请稍后重试。");
  } finally {
    marking.value = false;
  }
}

watch(rows, (nextRows) => {
  notifications.value = nextRows || [];
  void markUnreadNotifications();
});

onMounted(() => {
  window.addEventListener("treble:notification-received", handleNotificationReceived);
  void markUnreadNotifications();
});

onBeforeUnmount(() => {
  window.removeEventListener("treble:notification-received", handleNotificationReceived);
});
</script>

<template>
  <ErrorState v-if="error" :message="error" title="通知暂时无法打开" />
  <div v-else class="main notifications-page">
    <div class="wrapper">
      <section class="content module notifications-panel">
        <header class="module-header notifications-panel__header">
          <div>
            <h1>通知</h1>
            <p>与你有关的互动与系统消息</p>
          </div>
          <span v-if="marking" class="notifications-panel__status" role="status">正在标记已读...</span>
        </header>
        <ul v-if="notifications.length" class="notifications-list">
          <li
            v-for="notification in notifications"
            :key="notification.id"
            :class="{ 'notifications-list__item--read': notification.readAt }"
            class="notifications-list__item"
          >
            <span aria-hidden="true" class="notifications-list__marker" />
            <article class="notifications-list__body">
              <div class="notifications-list__meta">
                <div class="notifications-list__heading">
                  <strong>{{ notification.title || "系统通知" }}</strong>
                  <span
                    v-if="notification.notificationType === RespNotificationNotificationTypeEnum.NOTIFICATION_TYPE_ADMIN_STATION_ANNOUNCEMENT"
                    class="notifications-list__announcement"
                  >
                    公告
                  </span>
                </div>
                <time v-if="notification.createdAt">{{ fromNow(notification.createdAt) }}</time>
              </div>
              <MarkdownRenderer
                v-if="notification.notificationType === RespNotificationNotificationTypeEnum.NOTIFICATION_TYPE_ADMIN_STATION_ANNOUNCEMENT"
                :md="notification.content || ''"
                class="notifications-list__content vditor-reset"
              />
              <p v-else>{{ notification.content || "暂无通知内容。" }}</p>
            </article>
          </li>
        </ul>
        <EmptyState v-else />
      </section>
    </div>
  </div>
</template>

<style scoped>
.notifications-page {
  padding: 20px 0;
}

.notifications-panel {
  overflow: hidden;
}

.notifications-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
}

.notifications-panel__header h1 {
  margin: 0;
  color: var(--text-color);
  font-size: 18px;
  line-height: 24px;
}

.notifications-panel__header p {
  margin: 3px 0 0;
  color: var(--text-fade-color);
  font-size: 12px;
  line-height: 18px;
}

.notifications-panel__status {
  flex: 0 0 auto;
  color: var(--text-fade-color);
  font-size: 12px;
}

.notifications-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.notifications-list__item {
  position: relative;
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr);
  gap: 14px;
  padding: 18px 22px;
  border-top: 1px solid var(--layer-border-color);
  background: var(--layer-background-color);
  transition: background-color 160ms ease;
}

.notifications-list__item:hover {
  background: var(--background-secondary-color);
}

.notifications-list__marker {
  align-self: start;
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 50%;
  background: var(--link-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--link-color) 14%, transparent);
}

.notifications-list__item--read .notifications-list__marker {
  background: var(--layer-border-color);
  box-shadow: none;
}

.notifications-list__body {
  min-width: 0;
}

.notifications-list__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.notifications-list__heading {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
}

.notifications-list__meta strong {
  min-width: 0;
  color: var(--text-color);
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
  overflow-wrap: anywhere;
}

.notifications-list__meta time {
  flex: 0 0 auto;
  color: var(--text-fade-color);
  font-size: 12px;
  line-height: 18px;
}

.notifications-list__announcement {
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--link-color) 24%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, var(--link-color) 9%, var(--layer-background-color));
  color: var(--link-color);
  font-size: 12px;
  line-height: 16px;
}

.notifications-list__item p {
  margin: 7px 0 0;
  color: var(--text-gray-color);
  font-size: 13px;
  line-height: 22px;
  overflow-wrap: anywhere;
}

.notifications-list__content {
  margin-top: 7px;
  color: var(--text-gray-color);
}

.notifications-list__item--read strong,
.notifications-list__item--read p {
  color: var(--text-fade-color);
  font-weight: 400;
}

:global(html[data-theme="dark"]) .notifications-list__item {
  border-color: #1f252b;
  background: #2f363d;
}

:global(html[data-theme="dark"]) .notifications-list__item--read {
  background: #24292e;
}

:global(html[data-theme="dark"]) .notifications-list__item:hover,
:global(html[data-theme="dark"]) .notifications-list__item--read:hover {
  background: #3a444d;
}

:global(html[data-theme="dark"]) .notifications-list__item--read .notifications-list__marker {
  background: #586069;
}

:global(html[data-theme="dark"]) .notifications-list__item--read strong,
:global(html[data-theme="dark"]) .notifications-list__item--read p,
:global(html[data-theme="dark"]) .notifications-list__meta time {
  color: #aeb8c2;
}

:global(html[data-theme="dark"]) .notifications-list__announcement {
  border-color: color-mix(in srgb, var(--link-color) 35%, transparent);
  background: color-mix(in srgb, var(--link-color) 16%, var(--layer-background-color));
}

@media (max-width: 768px) {
  .notifications-page {
    padding: 10px 0;
  }

  .notifications-panel__header,
  .notifications-list__item {
    padding-right: 15px;
    padding-left: 15px;
  }

  .notifications-list__meta {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .notifications-list__heading {
    flex-wrap: wrap;
  }

  .notifications-list__meta time {
    font-size: 11px;
  }
}
</style>
