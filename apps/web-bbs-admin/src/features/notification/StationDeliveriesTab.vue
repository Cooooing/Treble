<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import { notificationDateRange, type DeliveryFilter, type DeliveryPageConfig } from "./page-config";
import NotificationDeliveryChannelPage from "./NotificationDeliveryChannelPage.vue";

const filters: DeliveryFilter[] = [
  { key: "receiverId", label: "directory.notification.receiverId", type: "text" },
  { key: "eventId", label: "directory.notification.eventId", type: "text" },
  { key: "batchId", label: "directory.notification.batchId", type: "text" },
  { key: "notificationType", label: "directory.notification.type", type: "text" },
  { key: "status", label: "common.status", type: "status" },
  { key: "createdAt", label: "common.createdAt", type: "date" },
];

const config: DeliveryPageConfig = {
  filters,
  page: (request) => adminSdk.stationDeliveries.pageStationDeliveries({ pageStationDeliveriesReq: request }),
  buildRequest: (page, values) => {
    const createdAt = notificationDateRange(values.createdAt);
    return {
      ...page,
      receiverId: values.receiverId || undefined,
      eventId: values.eventId || undefined,
      batchId: values.batchId || undefined,
      notificationType: values.notificationType || undefined,
      status: values.status === "__all__" ? undefined : values.status,
      createdAfter: createdAt.start,
      createdBefore: createdAt.end,
    };
  },
  columns: ({ contentColumn, basicColumn }) => [
    basicColumn("receiverName", "directory.notification.receiverName"),
    basicColumn("receiverId", "directory.notification.receiverId", 130),
    basicColumn("batchId", "directory.notification.batchId", 130),
    contentColumn("directory.notification.announcementTitle", "title"),
    contentColumn("directory.notification.content", "content", "markdown"),
    basicColumn("readAt", "directory.notification.readAt", 190),
  ],
};
</script>

<template><NotificationDeliveryChannelPage :config="config" /></template>
