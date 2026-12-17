<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { STabs } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useAuthStore } from "@/stores/auth";
import StationDeliveriesTab from "./StationDeliveriesTab.vue";
import EmailDeliveriesTab from "./EmailDeliveriesTab.vue";
import TencentSMSDeliveriesTab from "./TencentSMSDeliveriesTab.vue";
import LarkWebhookDeliveriesTab from "./LarkWebhookDeliveriesTab.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { t } = useI18n();
const tabs = computed(() =>
  [
    {
      value: "station",
      label: t("directory.notification.templateChannels.station"),
      permission: "permission:notification.deliveries.station",
    },
    {
      value: "email",
      label: t("directory.notification.templateChannels.email"),
      permission: "permission:notification.deliveries.email",
    },
    {
      value: "tencent_sms",
      label: t("directory.notification.templateChannels.tencent_sms"),
      permission: "permission:notification.deliveries.tencent_sms",
    },
    {
      value: "lark_webhook",
      label: t("directory.notification.templateChannels.lark_webhook"),
      permission: "permission:notification.deliveries.lark_webhook",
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
      :aria-label="t('directory.notification.deliveries')"
    />
    <p v-if="tabs.length === 0" class="text-sm text-muted-foreground" role="status">
      {{ t("directory.notification.noAvailableChannel") }}
    </p>
    <StationDeliveriesTab v-else-if="channel === 'station'" />
    <EmailDeliveriesTab v-else-if="channel === 'email'" />
    <TencentSMSDeliveriesTab v-else-if="channel === 'tencent_sms'" />
    <LarkWebhookDeliveriesTab v-else />
  </section>
</template>
