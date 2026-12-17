<script setup lang="ts">
import { computed, h, onActivated, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCard, SCheckbox, SInput, SInputNumber, SSelect, STable, STag, STextarea, toast, type TableColumn, type DateRange } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import type { DelayedTask, DelayedTaskVersion, UpsertDelayedTaskReqHandlerNameEnum, UpsertDelayedTaskReqMisfirePolicyEnum, ScheduleDelayedTaskReqHandlerNameEnum, TriggerDelayedTaskReqHandlerNameEnum } from "@bass/bff_bbs_admin-sdk-fetch/models";
import DirectoryDateTimePicker from "@/components/DirectoryDateTimePicker.vue";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import DirectoryTableSkeleton from "@/components/DirectoryTableSkeleton.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminSdk } from "@/services/admin-sdk";
import { createLatestRequest } from "@/shared/latest-request";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

defineOptions({ name: "DelayedTasksPage" });

const all = "__all__";
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const preferences = usePreferencesStore();
const active = ref(false);
const loading = ref(true);
const rows = ref<DelayedTask[]>([]);
const page = ref(1);
const total = ref(0);
const filters = ref({ title: "", enabled: all });
const applied = ref({ ...filters.value });
const refreshKey = ref(0);
const request = createLatestRequest();
const availableRequest = createLatestRequest();
const available = ref<Array<{ handlerName?: string; title?: string }>>([]);
const editorOpen = ref(false);
const editorSaving = ref(false);
const editing = ref<DelayedTask>();
const form = ref({ handlerName: "", title: "", description: "", enabled: false, timeoutSeconds: 30, maxAttempts: 0, misfirePolicy: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL", staleAfterSeconds: 300 });
const triggerOpen = ref(false);
const triggerSaving = ref(false);
const trigger = ref({ handlerName: "", payload: "{}", scheduledAt: undefined as Exclude<DateRange["start"], null> | undefined });
const scheduleRange = computed<DateRange>({ get: () => ({ start: trigger.value.scheduledAt ?? null, end: null }), set: (value) => { trigger.value.scheduledAt = value.start ?? undefined; } });
const historyOpen = ref(false);
const historyLoading = ref(false);
const historyTask = ref<DelayedTask>();
const historyRows = ref<DelayedTaskVersion[]>([]);
const historyAdjacentVersion = ref<DelayedTaskVersion>();
const historyPage = ref(1);
const historyTotal = ref(0);
const historyRequest = createLatestRequest();
const pageSize = computed(() => preferences.settings.pageSize);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => total.value ? (page.value - 1) * pageSize.value + 1 : 0);
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const historyPageCount = computed(() => Math.max(1, Math.ceil(historyTotal.value / pageSize.value)));
const historyRangeStart = computed(() => historyTotal.value ? (historyPage.value - 1) * pageSize.value + 1 : 0);
const historyRangeEnd = computed(() => Math.min(historyTotal.value, historyPage.value * pageSize.value));
const canSave = computed(() => auth.hasPermission("permission:scheduler.tasks.save"));
const canSchedule = computed(() => auth.hasPermission("permission:scheduler.delayed.schedule"));
const enabledOptions = computed(() => [
  { value: all, label: t("directory.scheduler.allEnabled") },
  { value: "true", label: t("common.enabled") },
  { value: "false", label: t("common.disabled") },
]);
const misfireOptions = computed(() => [
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL", label: t("directory.scheduler.executeAll") },
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_LATEST", label: t("directory.scheduler.executeLatest") },
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_SKIP", label: t("directory.scheduler.skip") },
]);
const taskHandlerOptions = computed(() => [
  { value: "", label: t("directory.scheduler.selectHandler"), disabled: true },
  ...available.value.flatMap((item) => item.handlerName ? [{ value: item.handlerName, label: item.title || item.handlerName }] : []),
]);
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const taskColumns = computed<TableColumn<DelayedTask>[]>(() => [
  { accessorKey: "title", header: t("directory.scheduler.taskName"), size: 240, minSize: 150, resizable: true, cell: ({ row }) => directoryTableText(row.original.title, "font-600") },
  { accessorKey: "enabled", header: t("common.status"), size: 110, minSize: 100, resizable: true, cell: ({ row }) => h(STag, { color: row.original.enabled ? "success" : "secondary", variant: "soft" }, () => row.original.enabled ? t("common.enabled") : t("common.disabled")) },
  { accessorKey: "timeoutSeconds", header: t("directory.scheduler.timeout"), size: 120, minSize: 100, resizable: true, cell: ({ row }) => directoryTableText(`${row.original.timeoutSeconds} s`) },
  { accessorKey: "maxAttempts", header: t("directory.scheduler.attempts"), size: 120, minSize: 100, resizable: true, cell: ({ row }) => directoryTableText(row.original.maxAttempts) },
  { accessorKey: "misfirePolicy", header: t("directory.scheduler.misfire"), size: 190, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(misfireOptions.value.find((item) => item.value === row.original.misfirePolicy)?.label || t("common.unknown")) },
  { accessorKey: "staleAfterSeconds", header: t("directory.scheduler.staleAfter"), size: 150, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(`${row.original.staleAfterSeconds ?? "-"} s`) },
  { accessorKey: "description", header: t("directory.scheduler.descriptionLabel"), size: 260, minSize: 180, resizable: true, cell: ({ row }) => directoryTableText(row.original.description || "-") },
  { accessorKey: "updatedAt", header: t("directory.scheduler.updatedAt"), size: 190, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt || row.original.createdAt)) },
  { accessorKey: "updatedByName", header: t("directory.scheduler.updatedBy"), size: 150, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.updatedByName || "-") },
  { id: "actions", accessorFn: (row) => row.id, header: t("common.actions"), size: 208, minSize: 208, fixed: "end", resizable: true, cell: ({ row }) => h("div", { class: "flex items-center gap-2" }, [
    canSave.value ? h(SButton, { size: "sm", variant: "outline", onClick: () => openEditor(row.original) }, () => t("common.edit")) : null,
    h(SButton, { size: "sm", variant: "outline", onClick: () => void openHistory(row.original) }, () => t("directory.scheduler.history")),
    canSchedule.value ? h(SButton, { size: "sm", variant: "outline", onClick: () => openTrigger(row.original) }, () => t("directory.scheduler.trigger")) : null,
  ]) },
]);
const historyColumns = computed<TableColumn<DelayedTaskVersion>[]>(() => [
  ...[
    ["title", t("directory.scheduler.taskName"), (v: DelayedTaskVersion) => v.title],
    ["enabled", t("common.status"), (v: DelayedTaskVersion) => v.enabled ? t("common.enabled") : t("common.disabled")],
    ["timeoutSeconds", t("directory.scheduler.timeout"), (v: DelayedTaskVersion) => v.timeoutSeconds],
    ["maxAttempts", t("directory.scheduler.attempts"), (v: DelayedTaskVersion) => v.maxAttempts],
    ["misfirePolicy", t("directory.scheduler.misfire"), (v: DelayedTaskVersion) => misfireOptions.value.find((item) => item.value === v.misfirePolicy)?.label || v.misfirePolicy],
    ["staleAfterSeconds", t("directory.scheduler.staleAfter"), (v: DelayedTaskVersion) => v.staleAfterSeconds],
    ["description", t("directory.scheduler.descriptionLabel"), (v: DelayedTaskVersion) => v.description],
    ["version", t("directory.scheduler.version"), (v: DelayedTaskVersion) => v.version],
    ["updatedAt", t("directory.scheduler.updatedAt"), (v: DelayedTaskVersion) => formatTime(v.updatedAt || v.createdAt)],
  ].map(([id, header, read]) => ({ accessorFn: read as (row: DelayedTaskVersion) => unknown, id: id as string, header: header as string, size: id === "description" ? 240 : 160, minSize: 120, resizable: true, cell: ({ row }: { row: { original: DelayedTaskVersion } }) => {
    const index = historyRows.value.findIndex((item) => item.version === row.original.version);
    const previous = historyRows.value[index + 1] ?? (index === historyRows.value.length - 1 ? historyAdjacentVersion.value : undefined);
    const current = String((read as (item: DelayedTaskVersion) => unknown)(row.original) ?? "-");
    const changed = previous && (read as (item: DelayedTaskVersion) => unknown)(previous) !== (read as (item: DelayedTaskVersion) => unknown)(row.original);
    return h("span", { class: ["directory-table-cell-text", changed && "scheduler-history-changed"], title: current }, current);
  } } as TableColumn<DelayedTaskVersion>)),
]);

function formatTime(value?: Date | string) { const date = value ? new Date(value) : undefined; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "-"; }
function refresh() { refreshKey.value += 1; }
function timestamp(value: DateRange["start"]) { if (!value) return undefined; if (value instanceof Date) return value; const date = new Date(value.date); if (value.time) date.setHours(value.time.getHours(), value.time.getMinutes(), value.time.getSeconds(), value.time.getMilliseconds()); return date; }

async function loadTasks() {
  const id = request.begin(); loading.value = true;
  try {
    const result = await adminSdk.delayedTasks.pageDelayedTasks({ pageDelayedTasksReq: { page: { page: String(page.value), size: String(pageSize.value) }, query: { title: applied.value.title.trim() || undefined, enabled: applied.value.enabled === all ? undefined : applied.value.enabled === "true" } } });
    if (request.isCurrent(id)) { rows.value = result.rows ?? []; total.value = Number(result.page?.total ?? 0); }
  } catch (error) { if (request.isCurrent(id)) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed")); }
  finally { if (request.isCurrent(id)) loading.value = false; }
}

async function loadAvailable() {
  const id = availableRequest.begin();
  try {
    const result = await adminSdk.delayedTasks.listAvailableDelayedTasks({ listAvailableDelayedTasksReq: {} });
    if (availableRequest.isCurrent(id)) available.value = result.rows ?? [];
  } catch (error) { if (availableRequest.isCurrent(id)) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed")); }
}

function openEditor(row?: DelayedTask) {
  editing.value = row;
  form.value = row ? { handlerName: row.handlerName || "", title: row.title || "", description: row.description || "", enabled: row.enabled ?? false, timeoutSeconds: row.timeoutSeconds || 30, maxAttempts: row.maxAttempts ?? 0, misfirePolicy: row.misfirePolicy || "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL", staleAfterSeconds: row.staleAfterSeconds ?? 300 } : { handlerName: "", title: "", description: "", enabled: false, timeoutSeconds: 30, maxAttempts: 0, misfirePolicy: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL", staleAfterSeconds: 300 };
  editorOpen.value = true; void loadAvailable();
}

async function saveTask() {
  if (!form.value.handlerName || !form.value.title.trim()) { toast.error(t("directory.scheduler.operationFailed")); return; }
  editorSaving.value = true;
  try {
    await adminSdk.delayedTasks.upsertDelayedTask({ upsertDelayedTaskReq: { id: editing.value?.id, handlerName: form.value.handlerName as UpsertDelayedTaskReqHandlerNameEnum, title: form.value.title.trim(), description: form.value.description, enabled: form.value.enabled, timeoutSeconds: form.value.timeoutSeconds, maxAttempts: form.value.maxAttempts, misfirePolicy: form.value.misfirePolicy as UpsertDelayedTaskReqMisfirePolicyEnum, staleAfterSeconds: form.value.staleAfterSeconds } });
    editorOpen.value = false; toast.success(t("directory.scheduler.saveSuccess")); await loadTasks();
  } catch (error) { toast.error(error instanceof Error ? error.message : t("directory.scheduler.saveFailed")); }
  finally { editorSaving.value = false; }
}

function openTrigger(row: DelayedTask) { trigger.value = { handlerName: row.handlerName || "", payload: "{}", scheduledAt: undefined }; triggerOpen.value = true; }
async function runTrigger() {
  if (!trigger.value.handlerName) { toast.error(t("directory.scheduler.operationFailed")); return; }
  triggerSaving.value = true;
  try {
    if (trigger.value.scheduledAt) await adminSdk.delayedTasks.scheduleDelayedTask({ scheduleDelayedTaskReq: { handlerName: trigger.value.handlerName as ScheduleDelayedTaskReqHandlerNameEnum, payload: trigger.value.payload || "{}", scheduledAt: timestamp(trigger.value.scheduledAt)! } });
    else await adminSdk.delayedTasks.triggerDelayedTask({ triggerDelayedTaskReq: { handlerName: trigger.value.handlerName as TriggerDelayedTaskReqHandlerNameEnum, payload: trigger.value.payload || "{}" } });
    triggerOpen.value = false; toast.success(t("directory.scheduler.triggerSuccess")); await router.push("/scheduler/delayed-task-records");
  } catch (error) { toast.error(error instanceof Error ? error.message : t("directory.scheduler.operationFailed")); }
  finally { triggerSaving.value = false; }
}

async function openHistory(row: DelayedTask) { historyTask.value = row; historyRows.value = []; historyAdjacentVersion.value = undefined; historyPage.value = 1; historyTotal.value = 0; historyOpen.value = true; await loadHistory(); }
async function loadHistory() {
  if (!historyTask.value?.id) return;
  const taskId = historyTask.value.id;
  const id = historyRequest.begin(); historyLoading.value = true; historyRows.value = []; historyAdjacentVersion.value = undefined;
  try {
    const result = await adminSdk.delayedTasks.listDelayedTaskVersions({ listDelayedTaskVersionsReq: { delayedTaskId: taskId, page: { page: String(historyPage.value), size: String(pageSize.value) } } });
    if (!historyRequest.isCurrent(id)) return;
    historyRows.value = result.rows ?? []; historyTotal.value = Number(result.page?.total ?? 0);
    if (historyRows.value.length && historyPage.value * pageSize.value < historyTotal.value) {
      const next = await adminSdk.delayedTasks.listDelayedTaskVersions({ listDelayedTaskVersionsReq: { delayedTaskId: taskId, page: { page: String(historyPage.value + 1), size: String(pageSize.value) } } });
      if (historyRequest.isCurrent(id)) historyAdjacentVersion.value = next.rows?.[0];
    }
  } catch (error) { if (historyRequest.isCurrent(id)) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed")); }
  finally { if (historyRequest.isCurrent(id)) historyLoading.value = false; }
}

onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; request.invalidate(); historyRequest.invalidate(); availableRequest.invalidate(); editorOpen.value = false; triggerOpen.value = false; historyOpen.value = false; });
watch(() => [route.path, active.value, page.value, pageSize.value, applied.value, refreshKey.value], () => { if (active.value && (route.path === "/scheduler" || route.path.startsWith("/scheduler/"))) void loadTasks(); }, { deep: true });
watch([historyPage, pageSize], () => { if (active.value && historyOpen.value) void loadHistory(); });
</script>

<template>
  <section class="directory-page scheduler-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form directory-filter-form--scheduler-config" @submit.prevent="applied = { ...filters }; page = 1; refresh()">
        <label>{{ t("directory.scheduler.taskName") }}<SInput v-model="filters.title" :placeholder="t('directory.scheduler.searchPlaceholder')" /></label>
        <label>{{ t("directory.scheduler.enabled") }}<SSelect :key="`${locale}-enabled`" v-model="filters.enabled" :items="enabledOptions" /></label>
        <div class="directory-filter-actions"><SButton type="button" variant="outline" @click="filters = { title: '', enabled: all }; applied = { ...filters }; page = 1; refresh()">{{ t("common.reset") }}</SButton><SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton></div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar"><h2>{{ t("directory.scheduler.delayedConfig") }}</h2><SButton v-if="canSave" size="sm" @click="openEditor()"><Icon icon="lucide:plus" />{{ t("common.create") }}</SButton></div>
      <DirectoryTableSkeleton v-if="loading" :columns="6" />
      <STable v-else :data="rows" :columns="taskColumns" :content-props="tableContentProps" :row-key="(row) => row.id || ''" class="directory-table" variant="simple" size="sm" :bordered="false" :rounded="false" virtual :estimate-size="44" height="100%" :aria-busy="loading" />
      <DirectoryPagination v-model:page="page" :total="total" :page-count="pageCount" :range-start="rangeStart" :range-end="rangeEnd" :disabled="loading" @page-size-change="page = 1" />
    </SCard>

    <SDialog v-model:open="editorOpen" :title="editing ? t('directory.scheduler.edit') : t('common.create')" size="lg" :ui="{ popup: 'flex h-[min(640px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[840px] flex-col', content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6', footer: 'shrink-0' }">
      <form id="delayed-task-form" class="grid min-h-0 flex-1 grid-cols-1 content-start gap-x-5 gap-y-4 overflow-y-auto sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center" @submit.prevent="saveTask">
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.handler") }}</span><SSelect v-model="form.handlerName" :items="taskHandlerOptions" :disabled="Boolean(editing)" /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.taskName") }}</span><SInput v-model="form.title" required :maxlength="128" /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.descriptionLabel") }}</span><SInput v-model="form.description" :maxlength="512" /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.timeout") }}</span><SInputNumber v-model="form.timeoutSeconds" :min="1" :max="86400" :step="1" required /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.attempts") }} ({{ t("directory.scheduler.attemptsFallback") }})</span><SInputNumber v-model="form.maxAttempts" :min="0" :max="100" :step="1" required /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.misfire") }}</span><SSelect v-model="form.misfirePolicy" :items="misfireOptions" /></label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center"><span>{{ t("directory.scheduler.staleAfter") }}</span><SInputNumber v-model="form.staleAfterSeconds" :min="1" :max="604800" :step="1" /></label>
        <label class="flex min-h-10 items-center gap-3 text-sm sm:col-span-2 sm:pl-[180px]"><SCheckbox v-model="form.enabled" />{{ t("common.enabled") }}</label>
      </form>
      <template #footer><SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton><SButton form="delayed-task-form" type="submit" :loading="editorSaving">{{ t("common.save") }}</SButton></template>
    </SDialog>

    <SDialog v-model:open="triggerOpen" :title="t('directory.scheduler.trigger')" size="lg" :ui="{ popup: 'w-[calc(100vw-2rem)] max-w-[720px]', content: 'p-5 sm:p-6', footer: 'shrink-0' }">
      <form id="delayed-trigger-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="runTrigger"><label class="grid gap-2 text-sm"><span>{{ t("directory.scheduler.handler") }}</span><SInput v-model="trigger.handlerName" disabled /></label><label class="grid gap-2 text-sm"><span>{{ t("directory.scheduler.scheduleAt") }}</span><DirectoryDateTimePicker v-model="scheduleRange" mode="single" :label="t('directory.scheduler.scheduleAt')" /></label><label class="grid gap-2 text-sm sm:col-span-2"><span>{{ t("directory.scheduler.payload") }}</span><STextarea v-model="trigger.payload" :rows="7" resize="vertical" spellcheck="false" /></label></form>
      <template #footer><SButton variant="outline" :disabled="triggerSaving" @click="triggerOpen = false">{{ t("common.cancel") }}</SButton><SButton form="delayed-trigger-form" type="submit" :loading="triggerSaving">{{ trigger.scheduledAt ? t("directory.scheduler.schedule") : t("directory.scheduler.trigger") }}</SButton></template>
    </SDialog>

    <SDialog v-model:open="historyOpen" :title="t('directory.scheduler.historyTitle', { name: historyTask?.title || '' })" size="xl" :ui="{ popup: 'flex h-[min(760px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[1400px] flex-col', content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6', footer: 'shrink-0' }">
      <p v-if="historyRows.length === 0 && !historyLoading" class="scheduler-empty">{{ t("directory.scheduler.noHistory") }}</p>
      <STable v-else :data="historyRows" :columns="historyColumns" :content-props="tableContentProps" :row-key="(row) => row.version || row.id || ''" class="directory-table" variant="simple" size="sm" :bordered="false" :rounded="false" />
      <DirectoryPagination v-if="historyTotal > 0" v-model:page="historyPage" :total="historyTotal" :page-count="historyPageCount" :range-start="historyRangeStart" :range-end="historyRangeEnd" :disabled="historyLoading" />
      <template #footer><SButton variant="outline" @click="historyOpen = false">{{ t("common.cancel") }}</SButton></template>
    </SDialog>
  </section>
</template>

<style scoped>
.scheduler-page { min-width: 0; }
.scheduler-empty { padding: 24px; color: var(--muted-foreground); text-align: center; font-size: 13px; }
:global(td:has(> .scheduler-history-changed)) { background: color-mix(in srgb, hsl(var(--warning)) 16%, hsl(var(--card))); }
</style>
