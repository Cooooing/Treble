<script setup lang="ts">
import { computed, h, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import {
  SButton,
  SCard,
  SAvatar,
  SCheckbox,
  SDialog,
  SInput,
  SSelect,
  STable,
  STextarea,
  toast,
  type DateRange,
  type TableColumn,
} from "@vean/ui";
import { useI18n } from "vue-i18n";
import type { AnnouncementFilterValues, AnnouncementPageConfig } from "./page-config";
import DirectoryDateTimePicker from "@/components/DirectoryDateTimePicker.vue";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import NotificationSearchPanel from "./NotificationSearchPanel.vue";
import NotificationContentPreview from "./NotificationContentPreview.vue";
import AnnouncementAudiencePicker from "./AnnouncementAudiencePicker.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";

const props = defineProps<{ config: AnnouncementPageConfig }>();
const { t, locale } = useI18n();
const auth = useAuthStore();
const pageSize = computed(() => usePreferencesStore().settings.pageSize);
const all = "__all__";
const rows = ref<any[]>([]);
const page = ref(1);
const total = ref(0);
const loading = ref(false);
const listRequest = createLatestRequest();
const filterDefaults: AnnouncementFilterValues = {
  title: "",
  audience: all as typeof all | "global" | "selected",
  scheduledAt: { start: null, end: null } as DateRange,
  createdAt: { start: null, end: null } as DateRange,
};
const filters = ref<AnnouncementFilterValues>({ ...filterDefaults });
const applied = ref<AnnouncementFilterValues>({ ...filterDefaults });
const createOpen = ref(false);
const saving = ref(false);
const isGlobal = ref(false);
const form = ref<Record<string, string>>({});
const scheduledAt = ref<Date>();
const selectedUserIDs = ref<string[]>([]);
const previewOpen = ref(false);
const previewContent = ref("");
const previewMode = computed(() => props.config.previewMode);
const audienceOpen = ref(false);
const audienceTitle = ref("");
const audienceRecipients = ref<any[]>([]);
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const canCreate = computed(() => auth.hasPermission("permission:notification.announcements.create"));
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const scheduleRange = computed<DateRange>({
  get: () => ({ start: scheduledAt.value ?? null, end: null }),
  set: (range) => {
    scheduledAt.value = dateTime(range.start);
  },
});

function dateTime(value?: DateRange["start"]): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  const result = new Date(value.date);
  if (value.time)
    result.setHours(
      value.time.getHours(),
      value.time.getMinutes(),
      value.time.getSeconds(),
      value.time.getMilliseconds(),
    );
  return result;
}

function formatTime(value?: Date) {
  return value ? new Date(value).toLocaleString(locale.value) : "-";
}

function openPreview(value: string | undefined) {
  previewContent.value = value || "-";
  previewOpen.value = true;
}

function previewCell(value: string | undefined, label: string) {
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
        onClick: () => openPreview(value),
      },
      () => h(Icon, { icon: "lucide:eye" }),
    ),
  ]);
}

function openAudience(row: any) {
  audienceTitle.value = row[props.config.titleKey] || "";
  audienceRecipients.value = row.recipients || [];
  audienceOpen.value = true;
}

function avatarUrl(recipient: any) {
  if (recipient.avatarUrl) return recipient.avatarUrl;
  const name = recipient.name || recipient.nickname || recipient.id;
  return `/api/bbs/v1/user/account/avatar?name=${encodeURIComponent(name)}`;
}

const columns = computed<TableColumn<any>[]>(() => {
  return [
    {
      accessorKey: "id",
      header: "ID",
      size: 90,
      minSize: 70,
      resizable: true,
      cell: ({ row }) => directoryTableText(row.original.id),
    },
    {
      accessorKey: props.config.titleKey,
      header: t(props.config.titleLabel),
      size: 250,
      minSize: 180,
      resizable: true,
      cell: ({ row }) => directoryTableText(row.original[props.config.titleKey] || "-"),
    },
    {
      accessorKey: props.config.bodyKey,
      header: t(props.config.bodyLabel),
      size: 320,
      minSize: 200,
      resizable: true,
      cell: ({ row }) =>
        previewCell(
          row.original[props.config.bodyKey],
          t(props.config.bodyLabel),
        ),
    },
    {
      accessorKey: "isGlobal",
      header: t("directory.notification.audience"),
      size: 180,
      minSize: 140,
      resizable: true,
      cell: ({ row }) =>
        row.original.isGlobal
          ? directoryTableText(t("directory.notification.allNormalAccounts"))
          : h("div", { class: "flex min-w-0 items-center gap-1" }, [
              h(
                "span",
                { class: "directory-table-cell-text min-w-0 flex-1" },
                t("directory.notification.selectedAccounts", { count: row.original.userIds?.length || 0 }),
              ),
              h(
                SButton,
                {
                  size: "sm",
                  variant: "ghost",
                  class: "h-7 w-7 shrink-0 p-0",
                  title: t("directory.notification.viewAudience"),
                  "aria-label": t("directory.notification.viewAudience"),
                  onClick: () => openAudience(row.original),
                },
                () => h(Icon, { icon: "lucide:eye" }),
              ),
            ]),
    },
    {
      accessorKey: "scheduledAt",
      header: t("directory.notification.scheduledAt"),
      size: 190,
      minSize: 160,
      resizable: true,
      cell: ({ row }) => directoryTableText(formatTime(row.original.scheduledAt)),
    },
    {
      accessorKey: "createdByName",
      header: t("directory.notification.createdBy"),
      size: 150,
      minSize: 120,
      resizable: true,
      cell: ({ row }) => directoryTableText(row.original.createdByName || "-"),
    },
    {
      accessorKey: "createdAt",
      header: t("common.createdAt"),
      size: 190,
      minSize: 160,
      resizable: true,
      cell: ({ row }) => directoryTableText(formatTime(row.original.createdAt)),
    },
  ];
});

async function load() {
  const requestId = listRequest.begin();
  loading.value = true;
  try {
    const result = await props.config.page(
      { page: { page: String(page.value), size: String(pageSize.value) } },
      applied.value,
    );
    if (!listRequest.isCurrent(requestId)) return;
    rows.value = result.rows || [];
    total.value = Number(result.page?.total || 0);
  } catch (error) {
    if (listRequest.isCurrent(requestId))
      toast.error(error instanceof Error ? error.message : t("directory.notification.loadFailed"));
  } finally {
    if (listRequest.isCurrent(requestId)) loading.value = false;
  }
}

function search() {
  applied.value = { ...filters.value };
  if (page.value !== 1) page.value = 1;
  else void load();
}

function reset() {
  filters.value = { ...filterDefaults, scheduledAt: { start: null, end: null }, createdAt: { start: null, end: null } };
  search();
}

function openCreate() {
  form.value = Object.fromEntries(props.config.fields.map((field) => [field.key, ""]));
  isGlobal.value = false;
  scheduledAt.value = undefined;
  selectedUserIDs.value = [];
  createOpen.value = true;
}

async function create() {
  if (!isGlobal.value && selectedUserIDs.value.length === 0) {
    toast.error(t("directory.notification.selectAudience"));
    return;
  }
  saving.value = true;
  try {
    await props.config.create({
      isGlobal: isGlobal.value,
      userIds: selectedUserIDs.value,
      scheduledAt: scheduledAt.value,
      fields: form.value,
    });
    createOpen.value = false;
    toast.success(t(props.config.createdMessage));
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.notification.operationFailed"));
  } finally {
    saving.value = false;
  }
}

watch([page, pageSize], () => void load(), { immediate: true });
onDeactivated(() => {
  listRequest.invalidate();
  loading.value = false;
});
</script>

<template>
  <NotificationSearchPanel
    :loading="loading"
    :reset-label="t('common.reset')"
    :search-label="t('common.search')"
    @reset="reset"
    @search="search"
  >
    <label class="grid gap-1 text-sm"
      >{{ t(config.titleLabel)
      }}<SInput v-model="filters.title"
    /></label>
    <label class="grid gap-1 text-sm"
      >{{ t("directory.notification.audience")
      }}<SSelect
        v-model="filters.audience"
        :items="[
          { label: t('common.all'), value: all },
          { label: t('directory.notification.allNormalAccounts'), value: 'global' },
          { label: t('directory.notification.selectedAccounts', { count: 0 }), value: 'selected' },
        ]"
    /></label>
    <label class="grid gap-1 text-sm"
      ><span>{{ t("directory.notification.scheduledAt") }}</span
      ><DirectoryDateTimePicker v-model="filters.scheduledAt" :label="t('directory.notification.scheduledAt')"
    /></label>
    <label class="grid gap-1 text-sm"
      ><span>{{ t("common.createdAt") }}</span
      ><DirectoryDateTimePicker v-model="filters.createdAt" :label="t('common.createdAt')"
    /></label>
  </NotificationSearchPanel>
  <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
    <div class="directory-table-toolbar">
      <h2>{{ t("directory.notification.announcements") }}</h2>
      <SButton v-if="canCreate" @click="openCreate">{{ t(config.createTitle) }}</SButton>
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
  <SDialog
    v-model:open="createOpen"
    :title="t(config.createTitle)"
    size="xl"
    :ui="{ popup: 'w-[min(1100px,calc(100vw-2rem))] max-w-none', content: 'max-h-[75vh] overflow-y-auto' }"
  >
    <div class="grid gap-5">
      <div class="flex items-center justify-between gap-3">
        <label class="flex items-center gap-2 text-sm"
          ><SCheckbox v-model="isGlobal" />{{ t("directory.notification.allNormalAccounts") }}</label
        >
        <span v-if="!isGlobal" class="text-sm text-muted-foreground">{{
          t("directory.notification.selectedCount", { count: selectedUserIDs.length })
        }}</span>
      </div>
      <AnnouncementAudiencePicker
        v-if="!isGlobal"
        v-model="selectedUserIDs"
        :channel="config.audienceChannel"
      />
      <label
        v-for="field in config.fields"
        :key="field.key"
        class="grid gap-1 text-sm"
        :class="field.multiline ? 'sm:col-span-2' : ''"
      >
        {{ t(field.label) }}
        <STextarea v-if="field.multiline" v-model="form[field.key]" :rows="field.rows || 10" />
        <SInput v-else v-model="form[field.key]" />
      </label>
      <label class="grid max-w-md gap-1 text-sm"
        ><span>{{ t("directory.notification.scheduledAtLabel") }}</span
        ><DirectoryDateTimePicker
          v-model="scheduleRange"
          mode="single"
          :label="t('directory.notification.scheduledAt')"
      /></label>
    </div>
    <template #footer>
      <SButton variant="outline" :disabled="saving" @click="createOpen = false">{{ t("common.cancel") }}</SButton>
      <SButton :loading="saving" @click="create">{{ t("common.save") }}</SButton>
    </template>
  </SDialog>
  <SDialog v-model:open="previewOpen" :title="t('directory.notification.content')" size="lg">
    <NotificationContentPreview
      :content="previewContent"
      :mode="previewMode"
      :title="t('directory.notification.emailHtmlPreview')"
    />
    <template #footer
      >
<SButton variant="outline" @click="previewOpen = false">{{ t("common.cancel") }}</SButton>
</template
    >
  </SDialog>
  <SDialog
    v-model:open="audienceOpen"
    :title="t('directory.notification.audienceTitle', { title: audienceTitle })"
    size="lg"
  >
    <div class="max-h-[60vh] overflow-auto border-y">
      <div
        v-for="recipient in audienceRecipients"
        :key="recipient.id"
        class="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-3 last:border-0"
      >
        <div class="flex min-w-0 items-center gap-3">
          <SAvatar
            :src="avatarUrl(recipient)"
            :fallback-label="recipient.name || recipient.nickname || recipient.id"
            size="sm"
          /><span class="truncate text-sm"
            >{{ recipient.name || "-"
            }}<span v-if="recipient.nickname" class="ml-2 text-muted-foreground">{{ recipient.nickname }}</span
            ><span v-if="recipient.email" class="ml-2 text-muted-foreground">{{ recipient.email }}</span></span
          >
        </div>
        <span class="text-xs text-muted-foreground">{{ recipient.id }}</span>
      </div>
      <p v-if="!audienceRecipients.length" class="p-4 text-center text-sm text-muted-foreground">-</p>
    </div>
    <template #footer
      >
<SButton variant="outline" @click="audienceOpen = false">{{ t("common.cancel") }}</SButton>
</template
    >
  </SDialog>
</template>
