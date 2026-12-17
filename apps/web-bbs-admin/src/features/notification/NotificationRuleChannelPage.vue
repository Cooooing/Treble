<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SCard, SInput, SSelect, SSwitch, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import NotificationSearchPanel from "./NotificationSearchPanel.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";
import type { RulePageConfig } from "./page-config";

const { t, locale } = useI18n();
const props = defineProps<{ config: RulePageConfig }>();
const auth = useAuthStore();
const pageSize = computed(() => usePreferencesStore().settings.pageSize);
const canUpdate = computed(() => auth.hasPermission("permission:notification.rules.update"));
const all = "__all__";
const filters = ref<{ type: string; language: string; enabled: typeof all | "true" | "false" }>({
  type: "",
  language: all,
  enabled: all,
});
const applied = ref({ ...filters.value });
const rows = ref<any[]>([]);
const loading = ref(false);
const page = ref(1);
const total = ref(0);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
let requestID = 0;

function formatTime(value?: Date) {
  return value ? new Date(value).toLocaleString(locale.value) : "-";
}
function pageRequest() {
  return { page: String(page.value), size: String(pageSize.value) };
}
const columns = computed<TableColumn<any>[]>(() => [
  {
    accessorKey: "notificationType",
    header: t("directory.notification.type"),
    size: 210,
    minSize: 160,
    resizable: true,
    cell: ({ row }) =>
      directoryTableText(
        t(`directory.notification.types.${row.original.notificationType}`, row.original.notificationType),
      ),
  },
  {
    accessorKey: "channel",
    header: t("directory.notification.channel"),
    size: 160,
    minSize: 130,
    resizable: true,
    cell: ({ row }) =>
      directoryTableText(t(`directory.notification.channels.${row.original.channel}`, row.original.channel)),
  },
  {
    accessorKey: "language",
    header: t("directory.notification.language"),
    size: 140,
    minSize: 110,
    resizable: true,
    cell: ({ row }) =>
      directoryTableText(t(`directory.notification.languages.${row.original.language}`, row.original.language)),
  },
  {
    accessorKey: "enabled",
    header: t("common.status"),
    size: 120,
    minSize: 100,
    resizable: true,
    cell: ({ row }) =>
      h(STag, { color: row.original.enabled ? "success" : "secondary", variant: "soft" }, () =>
        row.original.enabled ? t("common.enabled") : t("common.disabled"),
      ),
  },
  {
    accessorKey: "updatedByName",
    header: t("directory.notification.updatedBy"),
    size: 170,
    minSize: 120,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.updatedByName || "-"),
  },
  {
    accessorKey: "updatedAt",
    header: t("directory.notification.updatedAt"),
    size: 200,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt)),
  },
  {
    id: "actions",
    header: t("common.actions"),
    size: 100,
    minSize: 100,
    fixed: "end",
    resizable: true,
    cell: ({ row }) =>
      canUpdate.value
        ? h(SSwitch, {
            modelValue: row.original.enabled,
            "aria-label": t("directory.notification.toggleRule"),
            "onUpdate:modelValue": (enabled: unknown) =>
              void updateRule(row.original, enabled === true || enabled === "true"),
          })
        : undefined,
  },
]);

async function load() {
  const currentRequestID = ++requestID;
  loading.value = true;
  try {
    const request = {
      page: pageRequest(),
      notificationType: applied.value.type || undefined,
      language: applied.value.language === all ? undefined : applied.value.language,
      enabled: applied.value.enabled === all ? undefined : applied.value.enabled === "true",
    };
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
function reset() {
  filters.value = { type: "", language: all, enabled: all };
  search();
}
async function updateRule(row: any, enabled: boolean) {
  try {
    await props.config.update(row.id, enabled);
    toast.success(t("directory.notification.ruleSaved"));
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.notification.operationFailed"));
  }
}
watch(
  [page, pageSize],
  () => {
    page.value = page.value < 1 ? 1 : page.value;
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
      <label
        >{{ t("directory.notification.type")
        }}<SInput v-model="filters.type" :placeholder="t('directory.notification.typePlaceholder')"
      /></label>
      <label
        >{{ t("directory.notification.language")
        }}<SSelect
          v-model="filters.language"
          :items="[
            { label: t('common.all'), value: all },
            ...['zh_CN', 'zh_TW', 'en'].map((value) => ({
              label: t(`directory.notification.languages.${value}`),
              value,
            })),
          ]"
      /></label>
      <label
        >{{ t("common.status")
        }}<SSelect
          v-model="filters.enabled"
          :items="[
            { label: t('common.allStatus'), value: all },
            { label: t('common.enabled'), value: 'true' },
            { label: t('common.disabled'), value: 'false' },
          ]"
      /></label>
    </NotificationSearchPanel>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.notification.rules") }}</h2>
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
  </section>
</template>
