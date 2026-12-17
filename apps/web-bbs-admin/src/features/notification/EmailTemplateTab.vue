<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import type { TemplatePageConfig } from "./page-config";
import NotificationTemplateChannelPage from "./NotificationTemplateChannelPage.vue";

const config: TemplatePageConfig = {
  channel: "email",
  fields: [
    { key: "subjectTemplate", label: "emailSubjectTemplate", preview: true },
    { key: "bodyTemplate", label: "emailBodyTemplate", multiline: true, preview: true },
    { key: "contentType", label: "emailContentType" },
  ],
  page: (request) => adminSdk.emailTemplates.pageEmailTemplates({ pageEmailTemplatesReq: request }),
  update: (ruleId, values) =>
    adminSdk.emailTemplates.updateEmailTemplate({
      updateEmailTemplateReq: {
        ruleId,
        subjectTemplate: values.subjectTemplate,
        bodyTemplate: values.bodyTemplate,
        contentType: values.contentType,
      },
    }),
  pageVersions: (request) =>
    adminSdk.emailTemplates.pageEmailTemplateVersions({ pageEmailTemplateVersionsReq: request }),
  previewMode: (field) => (field === "bodyTemplate" ? "html" : "text"),
};
</script>

<template><NotificationTemplateChannelPage :config="config" /></template>
