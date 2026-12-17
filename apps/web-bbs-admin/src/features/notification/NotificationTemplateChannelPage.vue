<script setup lang="ts">
import { computed, h, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCard, SDialog, SInput, SSelect, STable, STextarea, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { parse as parseGoTemplate } from "@ctrl/golang-template";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import NotificationSearchPanel from "./NotificationSearchPanel.vue";
import NotificationContentPreview from "./NotificationContentPreview.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";
import type { TemplateFieldConfig, TemplatePageConfig } from "./page-config";

const { t, locale } = useI18n();
const auth = useAuthStore();
const props = defineProps<{ config: TemplatePageConfig }>();
const preferences = usePreferencesStore();
const pageSize = computed(() => preferences.settings.pageSize);
const all = "__all__";
const rows = ref<any[]>([]);
const loading = ref(false);
const listRequest = createLatestRequest();
const page = ref(1);
const total = ref(0);
const filters = ref({ notificationType: "", language: all });
const applied = ref({ ...filters.value });
const editorOpen = ref(false);
const editorSaving = ref(false);
const editing = ref<any>();
const form = ref<Record<string, string>>({});
const historyOpen = ref(false);
const historyLoading = ref(false);
const historyRequest = createLatestRequest();
const historyRows = ref<any[]>([]);
const historyPage = ref(1);
const historyTotal = ref(0);
onDeactivated(() => {
  listRequest.invalidate();
  historyRequest.invalidate();
  loading.value = false;
  historyLoading.value = false;
});
const historyRuleId = ref("");
const historyTitle = ref("");
const previewOpen = ref(false);
const previewResult = ref("");
const previewMode = ref<"text" | "markdown" | "html">("text");
const canUpdate = computed(() => auth.hasPermission("permission:notification.templates.update"));
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const historyPageCount = computed(() => Math.max(1, Math.ceil(historyTotal.value / pageSize.value)));
const historyRangeStart = computed(() => (historyTotal.value ? (historyPage.value - 1) * pageSize.value + 1 : 0));
const historyRangeEnd = computed(() => Math.min(historyTotal.value, historyPage.value * pageSize.value));
const fields = computed(() => props.config.fields);
const title = computed(() => t("directory.notification.templates"));
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };

function pageRequest(value: number) {
  return { page: String(value), size: String(pageSize.value) };
}

function formatTime(value?: Date) {
  return value ? new Date(value).toLocaleString(locale.value) : "-";
}

function fieldValue(row: Record<string, unknown>, field: TemplateFieldConfig) {
  const value = row[field.key];
  return Array.isArray(value) ? value.join("\n") : String(value ?? "");
}

function previewCell(value: string, label: string, field: TemplateFieldConfig) {
  return h("div", { class: "notification-template-cell" }, [
    h(
      "span",
      { class: "directory-table-cell-text notification-template-cell__text", title: value || "-" },
      value || "-",
    ),
    h(
      SButton,
      {
        size: "sm",
        variant: "ghost",
        class: "h-7 w-7 shrink-0 p-0",
        title: t("directory.notification.preview"),
        "aria-label": `${t("directory.notification.preview")} ${label}`,
        onClick: () => openPreview(value, field.key),
      },
      () => h(Icon, { icon: "lucide:eye" }),
    ),
  ]);
}

const columns = computed<TableColumn<any>[]>(() => [
  {
    accessorKey: "notificationType",
    header: t("directory.notification.type"),
    size: 200,
    minSize: 160,
    resizable: true,
    cell: ({ row }) =>
      directoryTableText(
        t(`directory.notification.types.${row.original.notificationType}`, row.original.notificationType),
      ),
  },
  {
    accessorKey: "language",
    header: t("directory.notification.language"),
    size: 130,
    minSize: 110,
    resizable: true,
    cell: ({ row }) =>
      directoryTableText(t(`directory.notification.languages.${row.original.language}`, row.original.language)),
  },
  ...fields.value.map((field) => ({
    accessorKey: field.key,
    header: t(`directory.notification.${field.label}`),
    size: field.multiline ? 300 : 190,
    minSize: field.multiline ? 220 : 140,
    resizable: true,
    cell: ({ row }: { row: { original: Record<string, unknown> } }) => {
      const value = fieldValue(row.original, field);
      return field.preview
        ? previewCell(value, t(`directory.notification.${field.label}`), field)
        : directoryTableText(value || "-");
    },
  })),
  {
    accessorKey: "updatedByName",
    header: t("directory.notification.updatedBy"),
    size: 160,
    minSize: 120,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.updatedByName || "-"),
  },
  {
    accessorKey: "updatedAt",
    header: t("directory.notification.updatedAt"),
    size: 190,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt)),
  },
  {
    id: "actions",
    accessorFn: (row) => row.ruleId,
    header: t("common.actions"),
    size: canUpdate.value ? 170 : 85,
    minSize: canUpdate.value ? 170 : 85,
    fixed: "end",
    resizable: true,
    cell: ({ row }) =>
      h("div", { class: "flex gap-2" }, [
        canUpdate.value
          ? h(SButton, { size: "sm", variant: "outline", onClick: () => openEditor(row.original) }, () =>
              t("common.edit"),
            )
          : null,
        h(SButton, { size: "sm", variant: "outline", onClick: () => void openHistory(row.original) }, () =>
          t("directory.notification.history"),
        ),
      ]),
  },
]);

const historyColumns = computed<TableColumn<any>[]>(() => [
  {
    accessorKey: "version",
    header: t("directory.notification.version"),
    size: 90,
    minSize: 75,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.version),
  },
  ...fields.value.map((field) => ({
    accessorKey: field.key,
    header: t(`directory.notification.${field.label}`),
    size: field.multiline ? 320 : 190,
    minSize: field.multiline ? 220 : 140,
    resizable: true,
    cell: ({ row }: { row: { original: Record<string, unknown> } }) => {
      const value = fieldValue(row.original, field);
      return field.preview
        ? previewCell(value, t(`directory.notification.${field.label}`), field)
        : directoryTableText(value || "-");
    },
  })),
  {
    accessorKey: "createdByName",
    header: t("directory.notification.changeBy"),
    size: 150,
    minSize: 120,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.createdByName || "-"),
  },
  {
    accessorKey: "createdAt",
    header: t("directory.notification.changeAt"),
    size: 190,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => directoryTableText(formatTime(row.original.createdAt)),
  },
]);

async function load() {
  const requestID = listRequest.begin();
  loading.value = true;
  try {
    const request = {
      page: pageRequest(page.value),
      notificationType: applied.value.notificationType.trim() || undefined,
      language: applied.value.language === all ? undefined : applied.value.language,
    };
    const result = await props.config.page(request);
    if (listRequest.isCurrent(requestID)) {
      rows.value = result.rows ?? [];
      total.value = Number(result.page?.total ?? 0);
    }
  } catch (error) {
    if (listRequest.isCurrent(requestID))
      toast.error(error instanceof Error ? error.message : t("directory.notification.loadFailed"));
  } finally {
    if (listRequest.isCurrent(requestID)) loading.value = false;
  }
}

function search() {
  applied.value = { ...filters.value };
  if (page.value === 1) void load();
  else page.value = 1;
}

function reset() {
  filters.value = { notificationType: "", language: all };
  search();
}

function openEditor(row: any) {
  editing.value = row;
  form.value = Object.fromEntries(fields.value.map((field) => [field.key, fieldValue(row, field)]));
  editorOpen.value = true;
}

async function save() {
  if (!editing.value) return;
  editorSaving.value = true;
  try {
    await props.config.update(editing.value.ruleId, form.value);
    editorOpen.value = false;
    toast.success(t("directory.notification.templateSaved"));
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.notification.operationFailed"));
  } finally {
    editorSaving.value = false;
  }
}

async function openHistory(row: any) {
  historyRuleId.value = row.ruleId;
  historyTitle.value = `${row.notificationType} · ${t(`directory.notification.templateChannels.${props.config.channel}`)} · ${row.language}`;
  historyPage.value = 1;
  historyRows.value = [];
  historyOpen.value = true;
  await loadHistory();
}

async function loadHistory() {
  if (!historyRuleId.value) return;
  const requestID = historyRequest.begin();
  historyLoading.value = true;
  try {
    const request = { ruleId: historyRuleId.value, page: pageRequest(historyPage.value) };
    const result = await props.config.pageVersions(request);
    if (historyRequest.isCurrent(requestID)) {
      historyRows.value = result.rows ?? [];
      historyTotal.value = Number(result.page?.total ?? 0);
    }
  } catch (error) {
    if (historyRequest.isCurrent(requestID))
      toast.error(error instanceof Error ? error.message : t("directory.notification.loadFailed"));
  } finally {
    if (historyRequest.isCurrent(requestID)) historyLoading.value = false;
  }
}

function openPreview(value: string, field: string) {
  previewMode.value = props.config.previewMode(field);
  try {
    previewResult.value = parseGoTemplate(value, {});
  } catch (error) {
    previewResult.value = value || "-";
    toast.error(error instanceof Error ? error.message : t("directory.notification.previewFailed"));
  }
  previewOpen.value = true;
}

watch([page, pageSize], () => void load(), { immediate: true });
watch([historyPage, pageSize], () => {
  if (historyOpen.value) void loadHistory();
});
</script>

<template>
  <section class="directory-page notification-page">
    <NotificationSearchPanel
      :loading="loading"
      :reset-label="t('common.reset')"
      :search-label="t('common.search')"
      @reset="reset"
      @search="search"
    >
      <label>
        {{ t("directory.notification.type") }}
        <SInput v-model="filters.notificationType" :placeholder="t('directory.notification.typePlaceholder')" />
      </label>
      <label>
        {{ t("directory.notification.language") }}
        <SSelect
          v-model="filters.language"
          :items="[
            { label: t('common.all'), value: all },
            ...['zh_CN', 'zh_TW', 'en'].map((value) => ({
              label: t(`directory.notification.languages.${value}`),
              value,
            })),
          ]"
        />
      </label>
    </NotificationSearchPanel>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ title }}</h2>
      </div>
      <STable
        :data="rows"
        :columns="columns"
        :content-props="tableContentProps"
        :row-key="(row: any) => row.ruleId"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        height="100%"
        :aria-busy="loading"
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
    <SDialog v-model:open="editorOpen" :title="t('directory.notification.editTemplate')" size="lg">
      <div class="grid gap-4 sm:grid-cols-2">
        <label
          v-for="field in fields"
          :key="field.key"
          class="grid gap-1 text-sm"
          :class="field.multiline ? 'sm:col-span-2' : ''"
        >
          {{ t(`directory.notification.${field.label}`) }}
          <STextarea v-if="field.multiline" v-model="form[field.key]" :rows="field.lines ? 5 : 10" />
          <SInput v-else v-model="form[field.key]" />
        </label>
      </div>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">
{{
          t("common.cancel")
        }}
</SButton>
        <SButton :loading="editorSaving" @click="save">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>
    <SDialog
      v-model:open="historyOpen"
      :title="t('directory.notification.historyTitle', { name: historyTitle })"
      size="xl"
      :ui="{ popup: 'w-[min(1200px,calc(100vw-2rem))] max-w-none' }"
    >
      <STable
        :data="historyRows"
        :columns="historyColumns"
        :content-props="tableContentProps"
        :row-key="(row: any) => row.version"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        height="min(55vh,560px)"
        :aria-busy="historyLoading"
      />
      <DirectoryPagination
        v-model:page="historyPage"
        :total="historyTotal"
        :page-count="historyPageCount"
        :range-start="historyRangeStart"
        :range-end="historyRangeEnd"
        :disabled="historyLoading"
        @page-size-change="historyPage = 1"
      />
      <template #footer
        >
<SButton variant="outline" @click="historyOpen = false">{{ t("common.cancel") }}</SButton>
</template
      >
    </SDialog>
    <SDialog v-model:open="previewOpen" :title="t('directory.notification.content')" size="lg">
      <NotificationContentPreview
        :content="previewResult || '-'"
        :mode="previewMode"
        :title="t('directory.notification.emailHtmlPreview')"
      />
      <template #footer>
        <SButton variant="outline" @click="previewOpen = false">{{ t("common.cancel") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>

<style scoped></style>
