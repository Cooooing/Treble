<script setup lang="ts">
import { adminSdk } from "@/services/admin-sdk";
import type { TemplatePageConfig } from "./page-config";
import NotificationTemplateChannelPage from "./NotificationTemplateChannelPage.vue";

const config: TemplatePageConfig = {
  channel: "tencent_sms",
  fields: [
    { key: "smsSdkAppId", label: "smsSdkAppId" },
    { key: "signName", label: "signName" },
    { key: "providerTemplateId", label: "providerTemplateId" },
    { key: "paramTemplates", label: "paramTemplates", multiline: true, lines: true, preview: true },
  ],
  page: (request) => adminSdk.tencentSMSTemplates.pageTencentSMSTemplates({ pageTencentSMSTemplatesReq: request }),
  update: (ruleId, values) =>
    adminSdk.tencentSMSTemplates.updateTencentSMSTemplate({
      updateTencentSMSTemplateReq: {
        ruleId,
        smsSdkAppId: values.smsSdkAppId,
        signName: values.signName,
        providerTemplateId: values.providerTemplateId,
        paramTemplates: (values.paramTemplates || "").split("\n").map((value) => value.trim()).filter(Boolean),
      },
    }),
  pageVersions: (request) =>
    adminSdk.tencentSMSTemplates.pageTencentSMSTemplateVersions({ pageTencentSMSTemplateVersionsReq: request }),
  previewMode: () => "text",
};
</script>

<template><NotificationTemplateChannelPage :config="config" /></template>
