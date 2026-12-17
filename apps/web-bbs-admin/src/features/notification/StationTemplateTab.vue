<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import type { TemplatePageConfig } from "./page-config";
import NotificationTemplateChannelPage from "./NotificationTemplateChannelPage.vue";

const config: TemplatePageConfig = {
  channel: "station",
  fields: [
    { key: "titleTemplate", label: "stationTitleTemplate", preview: true },
    { key: "contentTemplate", label: "stationContentTemplate", multiline: true, preview: true },
  ],
  page: (request) => adminSdk.stationTemplates.pageStationTemplates({ pageStationTemplatesReq: request }),
  update: (ruleId, values) =>
    adminSdk.stationTemplates.updateStationTemplate({
      updateStationTemplateReq: { ruleId, titleTemplate: values.titleTemplate, contentTemplate: values.contentTemplate },
    }),
  pageVersions: (request) =>
    adminSdk.stationTemplates.pageStationTemplateVersions({ pageStationTemplateVersionsReq: request }),
  previewMode: (field) => (field === "contentTemplate" ? "markdown" : "text"),
};
</script>

<template><NotificationTemplateChannelPage :config="config" /></template>
