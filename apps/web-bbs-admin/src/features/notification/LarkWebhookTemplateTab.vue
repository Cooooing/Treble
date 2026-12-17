<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import type { TemplatePageConfig } from "./page-config";
import NotificationTemplateChannelPage from "./NotificationTemplateChannelPage.vue";

const config: TemplatePageConfig = {
  channel: "lark_webhook",
  fields: [
    { key: "webhookId", label: "webhookId" },
    { key: "token", label: "token" },
    { key: "secret", label: "secret" },
    { key: "msgType", label: "msgType" },
    { key: "contentTemplate", label: "larkContentTemplate", multiline: true, preview: true },
  ],
  page: (request) => adminSdk.larkWebhookTemplates.pageLarkWebhookTemplates({ pageLarkWebhookTemplatesReq: request }),
  update: (ruleId, values) =>
    adminSdk.larkWebhookTemplates.updateLarkWebhookTemplate({
      updateLarkWebhookTemplateReq: {
        ruleId,
        webhookId: values.webhookId,
        token: values.token,
        secret: values.secret,
        msgType: values.msgType,
        contentTemplate: values.contentTemplate,
      },
    }),
  pageVersions: (request) =>
    adminSdk.larkWebhookTemplates.pageLarkWebhookTemplateVersions({ pageLarkWebhookTemplateVersionsReq: request }),
  previewMode: () => "text",
};
</script>

<template><NotificationTemplateChannelPage :config="config" /></template>
