<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { STabs } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useAuthStore } from "@/stores/auth";
import StationAnnouncementTab from "./StationAnnouncementTab.vue";
import EmailAnnouncementTab from "./EmailAnnouncementTab.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { t } = useI18n();
const tabs = computed(() =>
  [
    {
      value: "station",
      label: t("directory.notification.templateChannels.station"),
      permission: "permission:notification.announcements.station",
    },
    {
      value: "email",
      label: t("directory.notification.templateChannels.email"),
      permission: "permission:notification.announcements.email",
    },
  ].filter((tab) => auth.hasPermission(tab.permission)),
);
const channel = computed(() => {
  const requested = route.query.channel === "email" ? "email" : "station";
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
      :aria-label="t('directory.notification.announcements')"
    />
    <p v-if="tabs.length === 0" class="text-sm text-muted-foreground" role="status">
      {{ t("directory.notification.noAvailableChannel") }}
    </p>
    <StationAnnouncementTab v-else-if="channel === 'station'" />
    <EmailAnnouncementTab v-else />
  </section>
</template>
