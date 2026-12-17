<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import { notificationDateRange, type AnnouncementPageConfig } from "./page-config";
import NotificationAnnouncementChannelPage from "./NotificationAnnouncementChannelPage.vue";

const config: AnnouncementPageConfig = {
  titleKey: "title",
  bodyKey: "content",
  titleLabel: "directory.notification.announcementTitle",
  bodyLabel: "directory.notification.content",
  createTitle: "directory.notification.createAnnouncement",
  createdMessage: "directory.notification.announcementCreated",
  previewMode: "markdown",
  audienceChannel: "station",
  fields: [
    { key: "title", label: "directory.notification.announcementTitle" },
    { key: "content", label: "directory.notification.markdownBody", multiline: true, rows: 10 },
  ],
  page: (page, filters) => {
    const scheduledAtRange = notificationDateRange(filters.scheduledAt);
    const createdAtRange = notificationDateRange(filters.createdAt);
    return adminSdk.stationAnnouncements.pageStationAnnouncements({
      pageStationAnnouncementsReq: {
        ...page,
        query: {
          title: filters.title || undefined,
          isGlobal: filters.audience === "__all__" ? undefined : filters.audience === "global",
          scheduledAtRange: scheduledAtRange.start || scheduledAtRange.end ? scheduledAtRange : undefined,
          createdAtRange: createdAtRange.start || createdAtRange.end ? createdAtRange : undefined,
        },
      },
    });
  },
  create: ({ isGlobal, userIds, scheduledAt, fields }) =>
    adminSdk.stationAnnouncements.createStationAnnouncement({
      createStationAnnouncementReq: {
        isGlobal,
        userIds: isGlobal ? [] : userIds,
        title: fields.title,
        content: fields.content,
        scheduledAt,
      },
    }),
};
</script>

<template>
  <NotificationAnnouncementChannelPage :config="config" />
</template>
