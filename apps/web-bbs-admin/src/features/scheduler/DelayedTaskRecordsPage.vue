<script setup lang="ts">
import { computed, h, onActivated, onDeactivated, ref, watch } from "vue";
import { SButton, SCard, SInput, SInputNumber, SPopover, SSelect, STable, STag, SDialog, toast, type DateRange, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import type { DelayedTaskExecutionRecord } from "@bass/bff_bbs_admin-sdk-fetch/models";
import DirectoryDateTimePicker from "@/components/DirectoryDateTimePicker.vue";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import DirectoryTableSkeleton from "@/components/DirectoryTableSkeleton.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminSdk } from "@/services/admin-sdk";
import { createLatestRequest } from "@/shared/latest-request";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

defineOptions({ name: "DelayedTaskRecordsPage" });

const all = "__all__";
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const preferences = usePreferencesStore();
const active = ref(false);
const loading = ref(true);
const rows = ref<DelayedTaskExecutionRecord[]>([]);
const page = ref(1);
const total = ref(0);
const refreshKey = ref(0);
const request = createLatestRequest();
const filters = ref({ taskId: "", status: all, triggerType: all, scheduledAtRange: { start: null, end: null } as DateRange, durationFrom: null as number | null, durationTo: null as number | null, startedAtRange: { start: null, end: null } as DateRange, finishedAtRange: { start: null, end: null } as DateRange });
const applied = ref({ ...filters.value });
const confirmOpen = ref(false);
const confirming = ref(false);
const cancelTarget = ref<DelayedTaskExecutionRecord>();
const triggerOpen = ref(false);
const triggerSaving = ref(false);
const triggerTarget = ref<DelayedTaskExecutionRecord>();
const pageSize = computed(() => preferences.settings.pageSize);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => total.value ? (page.value - 1) * pageSize.value + 1 : 0);
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const canCancel = computed(() => auth.hasPermission("permission:scheduler.executions.cancel"));
const canTrigger = computed(() => auth.hasPermission("permission:scheduler.delayed.schedule"));
const statusOptions = computed(() => [
  { value: all, label: t("directory.scheduler.allStatuses") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_PENDING", label: t("directory.scheduler.pending") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_RUNNING", label: t("directory.scheduler.running") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_SUCCESS", label: t("directory.scheduler.success") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_FAILED", label: t("directory.scheduler.failed") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_TIMEOUT", label: t("directory.scheduler.timeoutStatus") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_CANCELED", label: t("directory.scheduler.canceled") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_SKIPPED", label: t("directory.scheduler.skipped") },
  { value: "SCHEDULER_TASK_EXECUTION_STATUS_RETRY_PENDING", label: t("directory.scheduler.retryPending") },
]);
const triggerOptions = computed(() => [
  { value: all, label: t("directory.scheduler.allTriggerTypes") },
  { value: "SCHEDULER_TASK_TRIGGER_TYPE_SCHEDULE", label: t("directory.scheduler.scheduledTrigger") },
  { value: "SCHEDULER_TASK_TRIGGER_TYPE_MANUAL", label: t("directory.scheduler.manual") },
]);
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const columns = computed<TableColumn<DelayedTaskExecutionRecord>[]>(() => [
  { accessorKey: "id", header: "ID", size: 90, minSize: 75, resizable: true, cell: ({ row }) => directoryTableText(row.original.id) },
  { accessorKey: "taskTitle", header: t("directory.scheduler.taskName"), size: 220, minSize: 150, resizable: true, cell: ({ row }) => directoryTableText(row.original.taskTitle || `#${row.original.delayedTaskId || "-"}`) },
  { accessorKey: "delayedTaskVersion", header: t("directory.scheduler.version"), size: 90, minSize: 75, resizable: true, cell: ({ row }) => directoryTableText(row.original.delayedTaskVersion || t("directory.scheduler.versionUnavailable")) },
  { accessorKey: "triggerType", header: t("directory.scheduler.triggerType"), size: 120, minSize: 105, resizable: true, cell: ({ row }) => directoryTableText(label(row.original.triggerType)) },
  { accessorKey: "status", header: t("directory.scheduler.status"), size: 150, minSize: 130, resizable: true, cell: ({ row }) => h(STag, { color: statusColor(row.original.status), variant: "soft" }, () => statusLabel(row.original.status)) },
  { accessorKey: "scheduledAt", header: t("directory.scheduler.scheduledAt"), size: 190, minSize: 170, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.scheduledAt)) },
  { accessorKey: "scheduleKey", header: t("directory.scheduler.scheduleKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.scheduleKey || "-") },
  { accessorKey: "attempt", header: t("directory.scheduler.attempts"), size: 120, minSize: 100, resizable: true, cell: ({ row }) => directoryTableText(t("directory.scheduler.attemptsValue", { attempt: row.original.attempt, max: row.original.maxAttempts })) },
  { accessorKey: "durationMs", header: t("directory.scheduler.duration"), size: 110, minSize: 90, resizable: true, cell: ({ row }) => directoryTableText(row.original.durationMs === undefined ? "-" : `${row.original.durationMs} ms`) },
  { accessorKey: "timeoutSeconds", header: t("directory.scheduler.timeout"), size: 110, minSize: 90, resizable: true, cell: ({ row }) => directoryTableText(`${row.original.timeoutSeconds} s`) },
  { accessorKey: "misfirePolicy", header: t("directory.scheduler.misfire"), size: 170, minSize: 140, resizable: true, cell: ({ row }) => directoryTableText(misfireLabel(row.original.misfirePolicy)) },
  { accessorKey: "staleAfterSeconds", header: t("directory.scheduler.staleAfter"), size: 130, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.staleAfterSeconds === undefined ? "-" : `${row.original.staleAfterSeconds} s`) },
  { accessorKey: "startedAt", header: t("directory.scheduler.startedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.startedAt)) },
  { accessorKey: "finishedAt", header: t("directory.scheduler.finishedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.finishedAt)) },
  { accessorKey: "workerId", header: t("directory.scheduler.worker"), size: 150, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(row.original.workerId || "-") },
  { accessorKey: "payload", header: t("directory.scheduler.payload"), size: 190, minSize: 150, resizable: true, cell: ({ row }) => h(SPopover, { showArrow: true }, { trigger: () => h(SButton, { size: "sm", variant: "ghost", class: "max-w-40 truncate", title: row.original.payload || "{}" }, () => row.original.payload || "{}"), default: () => h("pre", { class: "max-h-80 max-w-[min(80vw,560px)] overflow-auto whitespace-pre-wrap break-all p-3 text-xs" }, prettyJson(row.original.payload || "{}")) }) },
  { accessorKey: "businessKey", header: t("directory.scheduler.businessKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.businessKey || "-") },
  { accessorKey: "idempotencyKey", header: t("directory.scheduler.idempotencyKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.idempotencyKey || "-") },
  { accessorKey: "operatorName", header: t("directory.scheduler.operator"), size: 130, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.operatorName || "-") },
  { accessorKey: "canceledByName", header: t("directory.scheduler.canceledBy"), size: 130, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.canceledByName || "-") },
  { accessorKey: "lastError", header: t("directory.scheduler.failed"), size: 260, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(row.original.lastError || "-") },
  { accessorKey: "traceId", header: t("directory.scheduler.trace"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.traceId || "-") },
  { accessorKey: "createdAt", header: t("common.createdAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.createdAt)) },
  { accessorKey: "updatedAt", header: t("directory.scheduler.updatedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt)) },
  { id: "actions", accessorFn: (row) => row.id, header: t("common.actions"), size: 190, minSize: 190, fixed: "end", resizable: true, cell: ({ row }) => h("div", { class: "flex items-center gap-2" }, [
    canCancel.value && isCancelable(row.original.status) ? h(SButton, { size: "sm", variant: "outline", color: "destructive", onClick: () => { cancelTarget.value = row.original; confirmOpen.value = true; } }, () => t("directory.scheduler.cancelExecution")) : null,
    canTrigger.value ? h(SButton, { size: "sm", variant: "outline", onClick: () => { triggerTarget.value = row.original; triggerOpen.value = true; } }, () => t("directory.scheduler.trigger")) : null,
  ]) },
]);

function enumSuffix(value?: string) { return (value || "").split("_").at(-1) || ""; }
function label(value?: string) { return enumSuffix(value) === "MANUAL" ? t("directory.scheduler.manual") : t("directory.scheduler.scheduledTrigger"); }
function statusLabel(value?: string) { const key: Record<string, string> = { PENDING: "pending", RUNNING: "running", SUCCESS: "success", FAILED: "failed", TIMEOUT: "timeoutStatus", CANCELED: "canceled", SKIPPED: "skipped", RETRY_PENDING: "retryPending" }; return t(`directory.scheduler.${key[enumSuffix(value)] || "status"}`); }
function statusColor(value?: string) { const suffix = enumSuffix(value); return suffix === "SUCCESS" ? "success" : suffix === "FAILED" || suffix === "TIMEOUT" ? "destructive" : suffix === "RUNNING" ? "warning" : "secondary"; }
function isCancelable(value?: string) { return ["PENDING", "RUNNING", "RETRY_PENDING"].includes(enumSuffix(value)); }
function formatTime(value?: Date | string) { const date = value ? new Date(value) : undefined; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "-"; }
function prettyJson(value: string) { try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value || "{}"; } }
function misfireLabel(value?: string) { const suffix = enumSuffix(value); const keys: Record<string, string> = { EXECUTE_ALL: "executeAll", EXECUTE_LATEST: "executeLatest", SKIP: "skip" }; return keys[suffix] ? t(`directory.scheduler.${keys[suffix]}`) : t("common.unknown"); }
function timestamp(value: DateRange["start"]) { if (!value) return undefined; if (value instanceof Date) return value; const date = new Date(value.date); if (value.time) date.setHours(value.time.getHours(), value.time.getMinutes(), value.time.getSeconds(), value.time.getMilliseconds()); return date; }
function timeRange(value: DateRange) { const start = timestamp(value.start); const end = timestamp(value.end); return start || end ? { start, end } : undefined; }
function refresh() { refreshKey.value += 1; }

async function loadRecords() {
  const id = request.begin(); loading.value = true;
  try {
    const durationMsRange = { start: applied.value.durationFrom === null ? undefined : String(applied.value.durationFrom), end: applied.value.durationTo === null ? undefined : String(applied.value.durationTo) };
    const result = await adminSdk.delayedTasks.pageDelayedTaskExecutionRecords({ pageDelayedTaskExecutionRecordsReq: { page: { page: String(page.value), size: String(pageSize.value) }, query: { delayedTaskId: applied.value.taskId || undefined, status: applied.value.status === all ? undefined : applied.value.status as DelayedTaskExecutionRecord["status"], triggerType: applied.value.triggerType === all ? undefined : applied.value.triggerType as DelayedTaskExecutionRecord["triggerType"], scheduledAtRange: timeRange(applied.value.scheduledAtRange), startedAtRange: timeRange(applied.value.startedAtRange), finishedAtRange: timeRange(applied.value.finishedAtRange), durationMsRange: durationMsRange.start || durationMsRange.end ? durationMsRange : undefined } } });
    if (request.isCurrent(id)) { rows.value = result.rows ?? []; total.value = Number(result.page?.total ?? 0); }
  } catch (error) { if (request.isCurrent(id)) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed")); }
  finally { if (request.isCurrent(id)) loading.value = false; }
}

async function cancelExecution() {
  if (!cancelTarget.value?.id) return;
  confirming.value = true;
  try { await adminSdk.delayedTasks.cancelDelayedTaskExecution({ cancelDelayedTaskExecutionReq: { id: cancelTarget.value.id } }); confirmOpen.value = false; cancelTarget.value = undefined; toast.success(t("directory.scheduler.cancelSuccess")); await loadRecords(); }
  catch (error) { toast.error(error instanceof Error ? error.message : t("directory.scheduler.operationFailed")); }
  finally { confirming.value = false; }
}

async function triggerAgain() {
  if (!triggerTarget.value?.taskHandlerName) return;
  triggerSaving.value = true;
  try { await adminSdk.delayedTasks.triggerDelayedTask({ triggerDelayedTaskReq: { handlerName: triggerTarget.value.taskHandlerName, payload: triggerTarget.value.payload || "{}" } }); triggerOpen.value = false; toast.success(t("directory.scheduler.triggerSuccess")); await router.push("/scheduler/delayed-task-records"); }
  catch (error) { toast.error(error instanceof Error ? error.message : t("directory.scheduler.operationFailed")); }
  finally { triggerSaving.value = false; }
}

onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; request.invalidate(); confirmOpen.value = false; triggerOpen.value = false; });
watch(() => [route.path, active.value, page.value, pageSize.value, applied.value, refreshKey.value], () => { if (active.value && (route.path === "/scheduler" || route.path.startsWith("/scheduler/"))) void loadRecords(); }, { deep: true });
</script>

<template>
  <section class="directory-page scheduler-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form directory-filter-form--scheduler-records" @submit.prevent="applied = { ...filters, scheduledAtRange: { ...filters.scheduledAtRange }, startedAtRange: { ...filters.startedAtRange }, finishedAtRange: { ...filters.finishedAtRange } }; page = 1; refresh()">
        <label>{{ t("directory.scheduler.taskId") }}<SInput v-model="filters.taskId" inputmode="numeric" :placeholder="t('directory.scheduler.taskId')" /></label>
        <label>{{ t("directory.scheduler.status") }}<SSelect :key="`${locale}-status`" v-model="filters.status" :items="statusOptions" /></label>
        <label>{{ t("directory.scheduler.triggerType") }}<SSelect :key="`${locale}-trigger`" v-model="filters.triggerType" :items="triggerOptions" /></label>
        <label class="scheduler-record-range"><span>{{ t("directory.scheduler.scheduledAtRange") }}</span><DirectoryDateTimePicker v-model="filters.scheduledAtRange" :label="t('directory.scheduler.scheduledAtRange')" /></label>
        <label class="scheduler-record-range"><span>{{ t("directory.scheduler.durationRange") }}</span><div class="scheduler-record-range-inputs"><SInputNumber v-model="filters.durationFrom" :min="0" :step="10" :placeholder="t('directory.scheduler.filterFrom')" /><SInputNumber v-model="filters.durationTo" :min="0" :step="10" :placeholder="t('directory.scheduler.filterTo')" /></div></label>
        <label class="scheduler-record-range"><span>{{ t("directory.scheduler.startedAtRange") }}</span><DirectoryDateTimePicker v-model="filters.startedAtRange" :label="t('directory.scheduler.startedAtRange')" /></label>
        <label class="scheduler-record-range"><span>{{ t("directory.scheduler.finishedAtRange") }}</span><DirectoryDateTimePicker v-model="filters.finishedAtRange" :label="t('directory.scheduler.finishedAtRange')" /></label>
        <div class="directory-filter-actions"><SButton type="button" variant="outline" @click="filters = { taskId: '', status: all, triggerType: all, scheduledAtRange: { start: null, end: null }, durationFrom: null, durationTo: null, startedAtRange: { start: null, end: null }, finishedAtRange: { start: null, end: null } }; applied = { ...filters }; page = 1; refresh()">{{ t("common.reset") }}</SButton><SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton></div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar"><h2>{{ t("directory.scheduler.delayedRecords") }}</h2></div>
      <DirectoryTableSkeleton v-if="loading" :columns="8" />
      <STable v-else :data="rows" :columns="columns" :content-props="tableContentProps" :row-key="(row) => row.id || ''" class="directory-table" variant="simple" size="sm" :bordered="false" :rounded="false" virtual :estimate-size="44" height="100%" :aria-busy="loading" />
      <DirectoryPagination v-model:page="page" :total="total" :page-count="pageCount" :range-start="rangeStart" :range-end="rangeEnd" :disabled="loading" @page-size-change="page = 1" />
    </SCard>
    <SDialog v-model:open="confirmOpen" :title="t('directory.scheduler.cancelExecution')"><p class="text-sm text-muted-foreground">{{ t("directory.scheduler.confirmCancel", { id: cancelTarget?.id || 0 }) }}</p><template #footer><SButton variant="outline" :disabled="confirming" @click="confirmOpen = false">{{ t("common.cancel") }}</SButton><SButton color="destructive" :loading="confirming" @click="cancelExecution">{{ t("directory.scheduler.cancelExecution") }}</SButton></template></SDialog>
    <SDialog v-model:open="triggerOpen" :title="t('directory.scheduler.trigger')" size="lg" :ui="{ popup: 'w-[calc(100vw-2rem)] max-w-[720px]', content: 'p-5 sm:p-6', footer: 'shrink-0' }"><pre class="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded border bg-muted p-3 text-xs">{{ triggerTarget?.payload || "{}" }}</pre><template #footer><SButton variant="outline" :disabled="triggerSaving" @click="triggerOpen = false">{{ t("common.cancel") }}</SButton><SButton :loading="triggerSaving" @click="triggerAgain">{{ t("directory.scheduler.trigger") }}</SButton></template></SDialog>
  </section>
</template>

<style scoped>
.scheduler-page { min-width: 0; }
.scheduler-record-range { min-width: 0; }
.scheduler-record-range-inputs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
</style>
