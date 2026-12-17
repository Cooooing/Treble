<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import { notificationDateRange, type AnnouncementPageConfig } from "./page-config";
import NotificationAnnouncementChannelPage from "./NotificationAnnouncementChannelPage.vue";

const config: AnnouncementPageConfig = {
  titleKey: "subject",
  bodyKey: "htmlBody",
  titleLabel: "directory.notification.emailSubject",
  bodyLabel: "directory.notification.htmlBody",
  createTitle: "directory.notification.createEmailAnnouncement",
  createdMessage: "directory.notification.emailAnnouncementCreated",
  previewMode: "html",
  audienceChannel: "email",
  fields: [
    { key: "subject", label: "directory.notification.emailSubject" },
    { key: "htmlBody", label: "directory.notification.htmlBody", multiline: true, rows: 10 },
  ],
  page: (page, filters) => {
    const scheduledAtRange = notificationDateRange(filters.scheduledAt);
    const createdAtRange = notificationDateRange(filters.createdAt);
    return adminSdk.notificationEmailAnnouncements.pageEmailAnnouncements({
      pageEmailAnnouncementsReq: {
        ...page,
        query: {
          subject: filters.title || undefined,
          isGlobal: filters.audience === "__all__" ? undefined : filters.audience === "global",
          scheduledAtRange: scheduledAtRange.start || scheduledAtRange.end ? scheduledAtRange : undefined,
          createdAtRange: createdAtRange.start || createdAtRange.end ? createdAtRange : undefined,
        },
      },
    });
  },
  create: ({ isGlobal, userIds, scheduledAt, fields }) =>
    adminSdk.notificationEmailAnnouncements.createEmailAnnouncement({
      createEmailAnnouncementReq: {
        isGlobal,
        userIds: isGlobal ? [] : userIds,
        subject: fields.subject,
        htmlBody: fields.htmlBody,
        scheduledAt,
      },
    }),
};
</script>

<template>
  <NotificationAnnouncementChannelPage :config="config" />
</template>
