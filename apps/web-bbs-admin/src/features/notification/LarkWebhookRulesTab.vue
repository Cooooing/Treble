<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import type { RulePageConfig } from "./page-config";
import NotificationRuleChannelPage from "./NotificationRuleChannelPage.vue";

const config: RulePageConfig = {
  page: (request) => adminSdk.notificationRules.pageLarkWebhookNotificationRules({ pageLarkWebhookNotificationRulesReq: request }),
  update: (id, enabled) => adminSdk.notificationRules.updateNotificationRule({ updateNotificationRuleReq: { id, enabled } }),
};
</script>

<template><NotificationRuleChannelPage :config="config" /></template>
