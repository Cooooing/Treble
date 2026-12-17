<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import { notificationDateRange, type DeliveryFilter, type DeliveryPageConfig } from "./page-config";
import NotificationDeliveryChannelPage from "./NotificationDeliveryChannelPage.vue";

const filters: DeliveryFilter[] = [
  { key: "eventId", label: "directory.notification.eventId", type: "text" },
  { key: "notificationType", label: "directory.notification.type", type: "text" },
  { key: "status", label: "common.status", type: "status" },
  { key: "createdAt", label: "common.createdAt", type: "date" },
];

const config: DeliveryPageConfig = {
  filters,
  page: (request) => adminSdk.larkWebhookDeliveries.pageLarkWebhookDeliveries({ pageLarkWebhookDeliveriesReq: request }),
  buildRequest: (page, values) => {
    const createdAt = notificationDateRange(values.createdAt);
    return {
      ...page,
      eventId: values.eventId || undefined,
      notificationType: values.notificationType || undefined,
      status: values.status === "__all__" ? undefined : values.status,
      createdAfter: createdAt.start,
      createdBefore: createdAt.end,
    };
  },
  columns: ({ contentColumn, basicColumn }) => [
    basicColumn("webhookId", "directory.notification.webhookId", 180),
    basicColumn("providerStatus", "directory.notification.providerStatus", 130),
    contentColumn("directory.notification.requestBody", "requestBody"),
    contentColumn("directory.notification.providerResponse", "providerResponse"),
    basicColumn("sentAt", "directory.notification.sentAt", 190),
  ],
};
</script>

<template><NotificationDeliveryChannelPage :config="config" /></template>
