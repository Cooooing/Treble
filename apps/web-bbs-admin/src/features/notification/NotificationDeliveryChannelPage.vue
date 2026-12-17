<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import {
  SButton,
  SCard,
  SDialog,
  SInput,
  SSelect,
  STable,
  STag,
  toast,
  type DateRange,
  type TableColumn,
} from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryDateTimePicker from "@/components/DirectoryDateTimePicker.vue";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import NotificationSearchPanel from "./NotificationSearchPanel.vue";
import NotificationContentPreview from "./NotificationContentPreview.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { usePreferencesStore } from "@/stores/preferences";
import type { DeliveryFilterValues, DeliveryPageConfig } from "./page-config";

const { t, locale } = useI18n();
const props = defineProps<{ config: DeliveryPageConfig }>();
const pageSize = computed(() => usePreferencesStore().settings.pageSize);
const all = "__all__";
const filterDefaults: DeliveryFilterValues = {
  receiverId: "",
  eventId: "",
  batchId: "",
  notificationType: "",
  status: all,
  createdAt: { start: null, end: null },
};
const filters = ref<DeliveryFilterValues>({ ...filterDefaults });
const applied = ref<DeliveryFilterValues>({ ...filterDefaults });
const rows = ref<any[]>([]);
const loading = ref(false);
const page = ref(1);
const total = ref(0);
const previewOpen = ref(false);
const previewContent = ref("");
const previewMode = ref<"text" | "markdown" | "html">("text");
const statusValues = computed(() => ["PROCESSING", "SUCCEEDED", "SKIPPED", "FAILED", "UNKNOWN", "INTERNAL_ERROR", "RATE_LIMITED"].map(
  (value) => ({
    value: `NOTIFICATION_CHANNEL_STATUS_${value}`,
    label: t(`directory.notification.statuses.NOTIFICATION_CHANNEL_STATUS_${value}`),
  }),
));
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
let requestID = 0;
function formatTime(value?: Date) {
  return value ? new Date(value).toLocaleString(locale.value) : "-";
}
function openPreview(value: string | undefined, mode: "text" | "markdown" | "html" = "text") {
  previewContent.value = value || "-";
  previewMode.value = mode;
  previewOpen.value = true;
}
function contentColumn(
  label: string,
  key: string,
  mode: "text" | "markdown" | "html" = "text",
  format?: (row: Record<string, any>) => string,
) {
  return {
    accessorKey: key,
    header: t(label),
    size: 300,
    minSize: 180,
    resizable: true,
    cell: ({ row }: { row: { original: Record<string, any> } }) => {
      const value = format ? format(row.original) : row.original[key] || "-";
      return h("div", { class: "notification-template-cell" }, [
        h("span", { class: "directory-table-cell-text notification-template-cell__text", title: value }, value),
        h(
          SButton,
          {
            size: "sm",
            variant: "ghost",
            class: "h-7 w-7 shrink-0 p-0",
            title: t("directory.notification.preview"),
            "aria-label": t("directory.notification.preview"),
            onClick: () => openPreview(value, mode),
          },
          () => h(Icon, { icon: "lucide:eye" }),
        ),
      ]);
    },
  } as TableColumn<any>;
}
function basicColumn(key: string, label: string, size = 180) {
  return {
    accessorKey: key,
    header: t(label),
    size,
    minSize: Math.min(size, 120),
    resizable: true,
    cell: ({ row }: { row: { original: Record<string, any> } }) => {
      const value = row.original[key];
      if (value == null || value === "") return directoryTableText("-");
      if (key.endsWith("At")) return directoryTableText(formatTime(value));
      return directoryTableText(typeof value === "object" ? JSON.stringify(value) : value);
    },
  } as TableColumn<any>;
}
const columns = computed<TableColumn<any>[]>(() => {
  const status: TableColumn<any> = {
    accessorKey: "status",
    header: t("common.status"),
    size: 140,
    minSize: 120,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        {
          color: String(row.original.status).includes("SUCCEEDED")
            ? "success"
            : String(row.original.status).includes("FAILED")
              ? "destructive"
              : "warning",
          variant: "soft",
        },
        () => t(`directory.notification.statuses.${row.original.status}`, row.original.status || "-"),
      ),
  };
  return [
    basicColumn("createdAt", "common.createdAt"),
    basicColumn("notificationType", "directory.notification.type", 200),
    ...props.config.columns({ t: (key) => t(key), formatTime, contentColumn, basicColumn }),
    status,
    basicColumn("eventId", "directory.notification.eventId", 220),
  ];
});
async function load() {
  const currentRequestID = ++requestID;
  loading.value = true;
  try {
    const request = props.config.buildRequest(
      { page: { page: String(page.value), size: String(pageSize.value) } },
      applied.value,
    );
    const result = await props.config.page(request);
    if (currentRequestID === requestID) {
      rows.value = result.rows || [];
      total.value = Number(result.page?.total || 0);
    }
  } catch (error) {
    if (currentRequestID === requestID)
      toast.error(error instanceof Error ? error.message : t("directory.notification.loadFailed"));
  } finally {
    if (currentRequestID === requestID) loading.value = false;
  }
}
function search() {
  applied.value = { ...filters.value };
  if (page.value !== 1) {
    page.value = 1;
    return;
  }
  void load();
}
function updateTextFilter(key: string, value: string) {
  if (key === "receiverId" || key === "eventId" || key === "batchId" || key === "notificationType") {
    filters.value[key] = value;
  }
}
function updateStatusFilter(value: string) {
  filters.value.status = value;
}
function updateCreatedAtFilter(value: DateRange) {
  filters.value.createdAt = value;
}
function reset() {
  filters.value = { ...filterDefaults, createdAt: { start: null, end: null } };
  search();
}
watch(
  [page, pageSize],
  () => {
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <section class="directory-page">
    <NotificationSearchPanel
      :loading="loading"
      :reset-label="t('common.reset')"
      :search-label="t('common.search')"
      @reset="reset"
      @search="search"
    >
      <label v-for="filter in config.filters" :key="filter.key">
        <span>{{ t(filter.label) }}</span>
        <SInput
          v-if="filter.type === 'text'"
          :model-value="filters[filter.key] as string"
          @update:model-value="updateTextFilter(filter.key, $event)"
        />
        <SSelect
          v-else-if="filter.type === 'status'"
          :model-value="filters.status"
          :items="[{ label: t('common.allStatus'), value: all }, ...statusValues]"
          @update:model-value="updateStatusFilter(String($event))"
        />
        <DirectoryDateTimePicker
          v-else
          :model-value="filters.createdAt"
          :label="t(filter.label)"
          @update:model-value="updateCreatedAtFilter($event)"
        />
      </label>
    </NotificationSearchPanel>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.notification.deliveries") }}</h2>
      </div>
      <STable
        :data="rows"
        :columns="columns"
        :content-props="tableContentProps"
        :row-key="(row: any) => row.id"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        height="100%"
      />
      <DirectoryPagination
        v-model:page="page"
        :total="total"
        :page-count="pageCount"
        :range-start="rangeStart"
        :range-end="rangeEnd"
        :disabled="loading"
        @page-size-change="page = 1"
      />
    </SCard>
    <SDialog v-model:open="previewOpen" :title="t('directory.notification.content')" size="lg">
      <NotificationContentPreview
        :content="previewContent"
        :mode="previewMode"
        :title="t('directory.notification.emailHtmlPreview')"
      />
      <template #footer>
        <SButton variant="outline" @click="previewOpen = false">
          {{ t("common.cancel") }}
        </SButton>
      </template>
    </SDialog>
  </section>
</template>
