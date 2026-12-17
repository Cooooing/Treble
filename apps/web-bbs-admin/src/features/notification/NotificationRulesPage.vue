<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { STabs } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useAuthStore } from "@/stores/auth";
import StationRulesTab from "./StationRulesTab.vue";
import EmailRulesTab from "./EmailRulesTab.vue";
import TencentSMSRulesTab from "./TencentSMSRulesTab.vue";
import LarkWebhookRulesTab from "./LarkWebhookRulesTab.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { t } = useI18n();
const tabs = computed(() =>
  [
    {
      value: "station",
      label: t("directory.notification.templateChannels.station"),
      permission: "permission:notification.rules.station",
    },
    {
      value: "email",
      label: t("directory.notification.templateChannels.email"),
      permission: "permission:notification.rules.email",
    },
    {
      value: "tencent_sms",
      label: t("directory.notification.templateChannels.tencent_sms"),
      permission: "permission:notification.rules.tencent_sms",
    },
    {
      value: "lark_webhook",
      label: t("directory.notification.templateChannels.lark_webhook"),
      permission: "permission:notification.rules.lark_webhook",
    },
  ].filter((tab) => auth.hasPermission(tab.permission)),
);
const channel = computed(() => {
  const requested = typeof route.query.channel === "string" ? route.query.channel : "station";
  return tabs.value.some((tab) => tab.value === requested) ? requested : tabs.value[0]?.value || "station";
});
const activeChannel = computed({
  get: () => channel.value,
  set: (value: string) => {
    void router.replace({ query: { ...route.query, channel: value === "station" ? undefined : value } });
  },
});
</script>

<template>
  <section class="directory-page">
    <STabs
      v-model="activeChannel"
      :items="tabs"
      size="sm"
      :enable-indicator="false"
      :aria-label="t('directory.notification.rules')"
    />
    <p v-if="tabs.length === 0" class="text-sm text-muted-foreground" role="status">
      {{ t("directory.notification.noAvailableChannel") }}
    </p>
    <StationRulesTab v-else-if="channel === 'station'" />
    <EmailRulesTab v-else-if="channel === 'email'" />
    <TencentSMSRulesTab v-else-if="channel === 'tencent_sms'" />
    <LarkWebhookRulesTab v-else />
  </section>
</template>
