<script setup lang="ts">
import { computed, h, onActivated, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCalendar, SCalendarRange, SCard, SCheckbox, SDateField, SDateRangeField, SDialog, SInput, SInputNumber, SPopover, SSelect, STable, STag, STextarea, toast, type DateRange, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import type {
  DelayedTaskExecutionRecord as SdkDelayedTaskExecutionRecord,
  ScheduledTaskExecutionRecord as SdkScheduledTaskExecutionRecord,
} from "@bass/bff_bbs_admin-sdk-fetch/models";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import DirectoryTableSkeleton from "@/components/DirectoryTableSkeleton.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminSdk } from "@/services/admin-sdk";
import type { SchedulerExecutionRecord, SchedulerTask, SchedulerTaskKind, SchedulerTaskVersion } from "@/shared/types";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

defineOptions({ name: "SchedulerPage" });

type SchedulerView = "scheduled-config" | "scheduled-records" | "delayed-config" | "delayed-records";
type SchedulerTaskForm = {
  id?: string;
  handlerName: SchedulerTask["handlerName"] | "";
  title: string;
  description: string;
  enabled: boolean;
  cronSpec?: string;
  payload?: string;
  timeoutSeconds: number;
  maxAttempts: number;
  allowOverlap?: boolean;
  misfirePolicy: SchedulerTask["misfirePolicy"];
  staleAfterSeconds?: number;
};
const all = "__all__";
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const preferences = usePreferencesStore();
const view = computed<SchedulerView>(() => {
  switch (route.path) {
    case "/scheduler/scheduled-task-records": return "scheduled-records";
    case "/scheduler/delayed-tasks": return "delayed-config";
    case "/scheduler/delayed-task-records": return "delayed-records";
    default: return "scheduled-config";
  }
});
const active = ref(false);
const isSchedulerRoute = computed(() => route.path.startsWith("/scheduler/"));
const isRecordPage = computed(() => view.value.endsWith("records"));
const taskKind = computed<SchedulerTaskKind>(() => view.value.startsWith("delayed") ? "delayed" : "scheduled");
const recordKind = computed<SchedulerTaskKind>(() => taskKind.value);
const titleKey = computed(() => ({
  "scheduled-config": "directory.scheduler.scheduledConfig",
  "scheduled-records": "directory.scheduler.scheduledRecords",
  "delayed-config": "directory.scheduler.delayedConfig",
  "delayed-records": "directory.scheduler.delayedRecords",
}[view.value]));
const tasks = ref<SchedulerTask[]>([]);
const records = ref<SchedulerExecutionRecord[]>([]);
const available = ref<Array<{ handlerName?: string; title?: string; description?: string }>>([]);
const loading = ref(true);
const page = ref(1);
const total = ref(0);
const recordPage = ref(1);
const recordTotal = ref(0);
const filters = ref({ title: "", enabled: all });
const applied = ref({ ...filters.value });
const recordFilters = ref({
  taskId: "",
  status: all,
  triggerType: all,
  scheduledAtRange: { start: null, end: null } as DateRange,
  durationMsFrom: null as number | null,
  durationMsTo: null as number | null,
  startedAtRange: { start: null, end: null } as DateRange,
  finishedAtRange: { start: null, end: null } as DateRange,
});
const appliedRecordFilters = ref({ ...recordFilters.value });
const dateRangePickerOpen = ref({ scheduledAt: false, startedAt: false, finishedAt: false });
const editorOpen = ref(false);
const editorSaving = ref(false);
const editing = ref<SchedulerTask>();
const form = ref<SchedulerTaskForm>(newTaskForm("scheduled"));
const triggerOpen = ref(false);
const triggerSaving = ref(false);
const triggerForm = ref({ handlerName: "" as SchedulerTaskForm["handlerName"], payload: "{}", scheduledAt: undefined as Exclude<DateRange["start"], null> | undefined });
const triggerSchedulePickerOpen = ref(false);
const historyOpen = ref(false);
const historyLoading = ref(false);
const historyTask = ref<SchedulerTask>();
const historyRows = ref<SchedulerTaskVersion[]>([]);
const historyAdjacentVersion = ref<SchedulerTaskVersion>();
const historyPage = ref(1);
const historyTotal = ref(0);
const refreshRequest = ref(0);
let tableLoadID = 0;
const confirmation = ref<{ kind: "cancel"; record: SchedulerExecutionRecord }>();
const confirming = ref(false);
const confirmationOpen = ref(false);
const pageSize = computed(() => preferences.settings.pageSize);
const tableRequestKey = computed(() => {
  if (!active.value || !isSchedulerRoute.value) return "";
  return isRecordPage.value
    ? JSON.stringify([view.value, "records", recordPage.value, pageSize.value, appliedRecordFilters.value, refreshRequest.value])
    : JSON.stringify([view.value, "tasks", page.value, pageSize.value, applied.value, refreshRequest.value]);
});
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const recordPageCount = computed(() => Math.max(1, Math.ceil(recordTotal.value / pageSize.value)));
const recordRangeStart = computed(() => (recordTotal.value ? (recordPage.value - 1) * pageSize.value + 1 : 0));
const recordRangeEnd = computed(() => Math.min(recordTotal.value, recordPage.value * pageSize.value));
const historyPageCount = computed(() => Math.max(1, Math.ceil(historyTotal.value / pageSize.value)));
const historyRangeStart = computed(() => (historyTotal.value ? (historyPage.value - 1) * pageSize.value + 1 : 0));
const historyRangeEnd = computed(() => Math.min(historyTotal.value, historyPage.value * pageSize.value));
const canSave = computed(() => auth.hasPermission("permission:scheduler.tasks.save"));
const canTrigger = computed(() => auth.hasPermission("permission:scheduler.tasks.trigger"));
const canSchedule = computed(() => auth.hasPermission("permission:scheduler.delayed.schedule"));
const canCancel = computed(() => auth.hasPermission("permission:scheduler.executions.cancel"));
const enabledOptions = computed(() => [
  { value: all, label: t("directory.scheduler.allEnabled") },
  { value: "true", label: t("common.enabled") },
  { value: "false", label: t("common.disabled") },
]);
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
const misfireOptions = computed(() => [
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL", label: t("directory.scheduler.executeAll") },
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_LATEST", label: t("directory.scheduler.executeLatest") },
  { value: "SCHEDULER_TASK_MISFIRE_POLICY_SKIP", label: t("directory.scheduler.skip") },
]);
const handlerOptions = computed(() => available.value.flatMap((item) => {
  const handlerName = item.handlerName?.trim() || "";
  return handlerName ? [{ value: handlerName, label: item.title || handlerName }] : [];
}));
const unselectedHandler = "__unselected_handler__";
const selectedHandler = computed({
  get: () => form.value.handlerName || unselectedHandler,
  set: (value: string) => { form.value.handlerName = value === unselectedHandler ? "" : value as SchedulerTaskForm["handlerName"]; },
});
const taskHandlerOptions = computed(() => [
  { value: unselectedHandler, label: t("directory.scheduler.selectHandler"), disabled: true },
  ...handlerOptions.value,
]);
const tableVirtualizerOptions = { overscan: 8 };
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const taskColumns = computed<TableColumn<SchedulerTask>[]>(() => [
  { accessorKey: "title", header: t("directory.scheduler.taskName"), size: 240, minSize: 150, resizable: true, cell: ({ row }) => directoryTableText(row.original.title, "font-600") },
  ...(taskKind.value === "scheduled" ? [{ accessorFn: taskCronSpec, id: "cronSpec", header: t("directory.scheduler.cron"), size: 180, minSize: 140, resizable: true, cell: ({ row }: { row: { original: SchedulerTask } }) => directoryTableText(taskCronSpec(row.original)) } as TableColumn<SchedulerTask>] : []),
  { accessorKey: "enabled", header: t("common.status"), size: 110, minSize: 100, resizable: true, cell: ({ row }) => h(STag, { color: row.original.enabled ? "success" : "secondary", variant: "soft" }, () => (row.original.enabled ? t("common.enabled") : t("common.disabled"))) },
  { accessorKey: "timeoutSeconds", header: t("directory.scheduler.timeout"), size: 120, minSize: 100, resizable: true, cell: ({ row }) => directoryTableText(`${row.original.timeoutSeconds} s`) },
  { accessorKey: "staleAfterSeconds", header: t("directory.scheduler.staleAfter"), size: 150, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(row.original.staleAfterSeconds === undefined ? "-" : `${row.original.staleAfterSeconds} s`) },
  { accessorKey: "maxAttempts", header: t("directory.scheduler.attempts"), size: 140, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(row.original.maxAttempts) },
  { accessorKey: "misfirePolicy", header: t("directory.scheduler.misfire"), size: 190, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(misfireLabel(row.original.misfirePolicy)) },
  ...(taskKind.value === "scheduled" ? [{ accessorFn: (row) => "allowOverlap" in row && row.allowOverlap, id: "allowOverlap", header: t("directory.scheduler.overlap"), size: 160, minSize: 140, resizable: true, cell: ({ row }: { row: { original: SchedulerTask } }) => directoryTableText("allowOverlap" in row.original && row.original.allowOverlap ? t("common.enabled") : t("common.disabled")) } as TableColumn<SchedulerTask>] : []),
  { accessorKey: "description", header: t("directory.scheduler.descriptionLabel"), size: 260, minSize: 180, resizable: true, cell: ({ row }) => directoryTableText(row.original.description || "-") },
  ...(taskKind.value === "scheduled" ? [{ accessorFn: taskPayload, id: "payload", header: t("directory.scheduler.payload"), size: 240, minSize: 180, resizable: true, cell: ({ row }: { row: { original: SchedulerTask } }) => h(SPopover, { showArrow: true }, { trigger: () => h(SButton, { size: "sm", variant: "ghost", class: "max-w-40 truncate", title: taskPayload(row.original) || "{}" }, () => taskPayload(row.original) || "{}"), default: () => h("pre", { class: "max-h-80 max-w-[min(80vw,560px)] overflow-auto whitespace-pre-wrap break-all p-3 text-xs" }, prettyJson(taskPayload(row.original) || "{}")) }) } as TableColumn<SchedulerTask>] : []),
  { accessorKey: "version", header: t("directory.scheduler.version"), size: 90, minSize: 80, resizable: true, cell: ({ row }) => directoryTableText(row.original.version || t("directory.scheduler.versionUnavailable")) },
  { accessorKey: "updatedAt", header: t("directory.scheduler.updatedAt"), size: 190, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt || row.original.createdAt)) },
  { accessorKey: "updatedByName", header: t("directory.scheduler.updatedBy"), size: 150, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.updatedByName || "-") },
  {
    id: "actions", accessorFn: (row) => row.id, header: t("common.actions"), size: 208, minSize: 208, fixed: "end", resizable: true,
    cell: ({ row }) => h("div", { class: "flex items-center gap-2" }, [
      canSave.value ? h(SButton, { size: "sm", variant: "outline", onClick: () => openEditor(row.original) }, () => t("common.edit")) : null,
      h(SButton, { size: "sm", variant: "outline", onClick: () => void openVersionHistory(row.original) }, () => t("directory.scheduler.history")),
      canTrigger.value && (taskKind.value === "scheduled" || canSchedule.value) ? h(SButton, { size: "sm", variant: "outline", onClick: () => openTrigger(row.original) }, () => t("directory.scheduler.trigger")) : null,
    ]),
  },
]);
const recordColumns = computed<TableColumn<SchedulerExecutionRecord>[]>(() => [
  { accessorKey: "id", header: "ID", size: 90, minSize: 75, resizable: true, cell: ({ row }) => directoryTableText(row.original.id) },
  { accessorFn: recordTaskId, id: "taskId", header: t("directory.scheduler.taskName"), size: 220, minSize: 150, resizable: true, cell: ({ row }) => directoryTableText(row.original.taskTitle || `#${recordTaskId(row.original) ?? "-"}`) },
  { accessorFn: recordTaskVersion, id: "taskVersion", header: t("directory.scheduler.version"), size: 90, minSize: 75, resizable: true, cell: ({ row }) => directoryTableText(recordTaskVersion(row.original) || t("directory.scheduler.versionUnavailable")) },
  { accessorKey: "triggerType", header: t("directory.scheduler.triggerType"), size: 120, minSize: 105, resizable: true, cell: ({ row }) => directoryTableText(triggerLabel(row.original.triggerType)) },
  { accessorKey: "status", header: t("directory.scheduler.status"), size: 150, minSize: 130, resizable: true, cell: ({ row }) => h(STag, { color: statusColor(row.original.status), variant: "soft" }, () => statusLabel(row.original.status)) },
  { accessorKey: "scheduledAt", header: t("directory.scheduler.scheduledAt"), size: 190, minSize: 170, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.scheduledAt)) },
  { accessorKey: "scheduleKey", header: t("directory.scheduler.scheduleKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.scheduleKey || "-") },
  { accessorKey: "attempt", header: t("directory.scheduler.attempts"), size: 100, minSize: 90, resizable: true, cell: ({ row }) => directoryTableText(t("directory.scheduler.attemptsValue", { attempt: row.original.attempt, max: row.original.maxAttempts })) },
  { accessorKey: "durationMs", header: t("directory.scheduler.duration"), size: 100, minSize: 90, resizable: true, cell: ({ row }) => directoryTableText(row.original.durationMs === undefined ? "-" : `${row.original.durationMs} ms`) },
  { accessorKey: "timeoutSeconds", header: t("directory.scheduler.timeout"), size: 100, minSize: 90, resizable: true, cell: ({ row }) => directoryTableText(`${row.original.timeoutSeconds} s`) },
  { accessorKey: "misfirePolicy", header: t("directory.scheduler.misfire"), size: 140, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(misfireLabel(row.original.misfirePolicy)) },
  { accessorKey: "staleAfterSeconds", header: t("directory.scheduler.staleAfter"), size: 120, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.staleAfterSeconds === undefined ? "-" : `${row.original.staleAfterSeconds} s`) },
  { accessorKey: "startedAt", header: t("directory.scheduler.startedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.startedAt)) },
  { accessorKey: "finishedAt", header: t("directory.scheduler.finishedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.finishedAt)) },
  { accessorKey: "workerId", header: t("directory.scheduler.worker"), size: 150, minSize: 120, resizable: true, cell: ({ row }) => directoryTableText(row.original.workerId || "-") },
  { accessorKey: "payload", header: t("directory.scheduler.payload"), size: 170, minSize: 140, resizable: true, cell: ({ row }) => h(SPopover, { showArrow: true }, { trigger: () => h(SButton, { size: "sm", variant: "ghost", class: "max-w-40 truncate", title: row.original.payload || "{}" }, () => row.original.payload || "{}"), default: () => h("pre", { class: "max-h-80 max-w-[min(80vw,560px)] overflow-auto whitespace-pre-wrap break-all p-3 text-xs" }, prettyJson(row.original.payload || "{}")) }) },
  ...(recordKind.value === "delayed" ? [
    { accessorFn: recordBusinessKey, id: "businessKey", header: t("directory.scheduler.businessKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }: { row: { original: SchedulerExecutionRecord } }) => directoryTableText(recordBusinessKey(row.original) || "-") } as TableColumn<SchedulerExecutionRecord>,
    { accessorFn: recordIdempotencyKey, id: "idempotencyKey", header: t("directory.scheduler.idempotencyKey"), size: 180, minSize: 130, resizable: true, cell: ({ row }: { row: { original: SchedulerExecutionRecord } }) => directoryTableText(recordIdempotencyKey(row.original) || "-") } as TableColumn<SchedulerExecutionRecord>,
  ] : []),
  { accessorKey: "operatorName", header: t("directory.scheduler.operator"), size: 130, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.operatorName || "-") },
  { accessorKey: "canceledByName", header: t("directory.scheduler.canceledBy"), size: 130, minSize: 110, resizable: true, cell: ({ row }) => directoryTableText(row.original.canceledByName || "-") },
  { accessorKey: "lastError", header: t("directory.scheduler.failed"), size: 260, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(row.original.lastError || "-") },
  { accessorKey: "traceId", header: t("directory.scheduler.trace"), size: 180, minSize: 130, resizable: true, cell: ({ row }) => directoryTableText(row.original.traceId || "-") },
  { accessorKey: "createdAt", header: t("common.createdAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.createdAt)) },
  { accessorKey: "updatedAt", header: t("directory.scheduler.updatedAt"), size: 180, minSize: 160, resizable: true, cell: ({ row }) => directoryTableText(formatTime(row.original.updatedAt)) },
  {
    id: "actions", accessorFn: (row) => row.id, header: t("common.actions"), size: 160, minSize: 160, fixed: "end", resizable: true,
    cell: ({ row }) => h("div", { class: "flex items-center gap-2" }, [
      canCancel.value && isCancelable(row.original.status) ? h(SButton, { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmCancel(row.original) }, () => t("directory.scheduler.cancelExecution")) : null,
      canTrigger.value ? h(SButton, { size: "sm", variant: "outline", onClick: () => openRecordTrigger(row.original) }, () => t("directory.scheduler.trigger")) : null,
    ]),
  },
]);
const historyColumns = computed<TableColumn<SchedulerTaskVersion>[]>(() => {
  const fields: Array<{ key: string; label: string; read: (version: SchedulerTaskVersion) => unknown; format?: (version: SchedulerTaskVersion) => string }> = [
    { key: "title", label: t("directory.scheduler.taskName"), read: (version) => version.title },
  ];
  if (taskKind.value === "scheduled") fields.push({ key: "cronSpec", label: t("directory.scheduler.cron"), read: (version) => "cronSpec" in version ? version.cronSpec : undefined });
  fields.push(
    { key: "enabled", label: t("common.status"), read: (version) => version.enabled, format: (version) => version.enabled ? t("common.enabled") : t("common.disabled") },
    { key: "timeoutSeconds", label: t("directory.scheduler.timeout"), read: (version) => version.timeoutSeconds },
    { key: "staleAfterSeconds", label: t("directory.scheduler.staleAfter"), read: (version) => version.staleAfterSeconds },
    { key: "maxAttempts", label: t("directory.scheduler.attempts"), read: (version) => version.maxAttempts },
    { key: "misfirePolicy", label: t("directory.scheduler.misfire"), read: (version) => version.misfirePolicy, format: (version) => misfireLabel(version.misfirePolicy) },
  );
  if (taskKind.value === "scheduled") fields.push({ key: "allowOverlap", label: t("directory.scheduler.overlap"), read: (version) => "allowOverlap" in version ? version.allowOverlap : undefined, format: (version) => "allowOverlap" in version && version.allowOverlap ? t("common.enabled") : t("common.disabled") });
  fields.push({ key: "description", label: t("directory.scheduler.descriptionLabel"), read: (version) => version.description });
  if (taskKind.value === "scheduled") fields.push({ key: "payload", label: t("directory.scheduler.payload"), read: (version) => "payload" in version ? version.payload : undefined });
  fields.push(
    { key: "version", label: t("directory.scheduler.version"), read: (version) => version.version },
    { key: "updatedAt", label: t("directory.scheduler.updatedAt"), read: (version) => version.updatedAt || version.createdAt, format: (version) => formatTime(version.updatedAt || version.createdAt) },
  );
  return fields.map(({ key, label, read, format }) => ({
    accessorFn: read,
    id: key,
    header: label,
    size: key === "description" || key === "payload" ? 240 : key === "updatedAt" ? 190 : key === "title" || key === "cronSpec" || key === "misfirePolicy" ? 180 : key === "staleAfterSeconds" || key === "allowOverlap" ? 150 : key === "timeoutSeconds" || key === "maxAttempts" ? 120 : 90,
    minSize: key === "description" || key === "payload" ? 180 : key === "title" || key === "cronSpec" || key === "misfirePolicy" || key === "updatedAt" ? 150 : 90,
    resizable: true,
    cell: ({ row }) => {
      const index = historyRows.value.findIndex((version) => version.version === row.original.version);
      const previous = historyRows.value[index + 1] ?? (index === historyRows.value.length - 1 ? historyAdjacentVersion.value : undefined);
      const rawValue = read(row.original);
      const currentValue = format ? format(row.original) : String(rawValue ?? "-");
      const changed = previous && rawValue !== read(previous);
      return h("span", { class: ["directory-table-cell-text", changed && "scheduler-history-changed"], title: currentValue }, currentValue || "-");
    },
  }));
});

function newTaskForm(kind: SchedulerTaskKind): SchedulerTaskForm {
  return {
    handlerName: "",
    title: "",
    description: "",
    enabled: false,
    ...(kind === "scheduled" ? { cronSpec: "0 0 * * * *", payload: "{}", allowOverlap: false } : {}),
    timeoutSeconds: 30,
    maxAttempts: kind === "scheduled" ? 1 : 3,
    misfirePolicy: kind === "scheduled" ? "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_LATEST" : "SCHEDULER_TASK_MISFIRE_POLICY_EXECUTE_ALL",
  };
}

function formatTime(value?: Date | string) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
}

function taskCronSpec(task: SchedulerTask) {
  return "cronSpec" in task ? task.cronSpec : undefined;
}

function taskPayload(task: SchedulerTask) {
  return "payload" in task ? task.payload : undefined;
}

function recordTaskId(record: SchedulerExecutionRecord) {
  return recordKind.value === "scheduled"
    ? (record as SdkScheduledTaskExecutionRecord).scheduledTaskId
    : (record as SdkDelayedTaskExecutionRecord).delayedTaskId;
}

function recordTaskVersion(record: SchedulerExecutionRecord) {
  return recordKind.value === "scheduled"
    ? (record as SdkScheduledTaskExecutionRecord).scheduledTaskVersion
    : (record as SdkDelayedTaskExecutionRecord).delayedTaskVersion;
}

function recordBusinessKey(record: SchedulerExecutionRecord) {
  return "businessKey" in record ? record.businessKey : undefined;
}

function recordIdempotencyKey(record: SchedulerExecutionRecord) {
  return "idempotencyKey" in record ? record.idempotencyKey : undefined;
}

function prettyJson(value: string) {
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value || "{}"; }
}

function enumSuffix(value: string) {
  return value.split("_").at(-1) ?? value;
}

function statusLabel(value?: string) {
  const keys: Record<string, string> = {
    PENDING: "pending", RUNNING: "running", SUCCESS: "success", FAILED: "failed", TIMEOUT: "timeoutStatus", CANCELED: "canceled", SKIPPED: "skipped", RETRY_PENDING: "retryPending",
  };
  return t(`directory.scheduler.${keys[enumSuffix(value || "")] ?? "status"}`);
}

function triggerLabel(value?: string) {
  return enumSuffix(value || "") === "MANUAL" ? t("directory.scheduler.manual") : t("directory.scheduler.scheduledTrigger");
}

function misfireLabel(value?: string) {
  if (!value) return "-";
  return misfireOptions.value.find((option) => option.value === value)?.label ?? t("common.unknown");
}

function statusColor(value?: string) {
  const suffix = enumSuffix(value || "");
  if (suffix === "SUCCESS") return "success";
  if (suffix === "FAILED" || suffix === "TIMEOUT") return "destructive";
  if (suffix === "RUNNING") return "warning";
  return "secondary";
}

function isCancelable(value?: string) {
  return ["PENDING", "RUNNING", "RETRY_PENDING"].includes(enumSuffix(value || ""));
}

function openEditor(row?: SchedulerTask) {
  editing.value = row;
  form.value = row ? Object.assign(newTaskForm(taskKind.value), row) : newTaskForm(taskKind.value);
  editorOpen.value = true;
  void loadAvailable(taskKind.value);
}

async function openVersionHistory(row: SchedulerTask) {
  historyTask.value = row;
  historyRows.value = [];
  historyAdjacentVersion.value = undefined;
  historyPage.value = 1;
  historyTotal.value = 0;
  historyOpen.value = true;
  await loadVersionHistory();
}

async function loadVersionHistory() {
  if (!historyTask.value?.id) return;
  historyLoading.value = true;
  historyRows.value = [];
  historyAdjacentVersion.value = undefined;
  try {
    const pageReq = { page: String(historyPage.value), size: String(pageSize.value) };
    const result = taskKind.value === "scheduled"
      ? await adminSdk.scheduledTasks.listScheduledTaskVersions({ listScheduledTaskVersionsReq: { scheduledTaskId: historyTask.value.id, page: pageReq } })
      : await adminSdk.delayedTasks.listDelayedTaskVersions({ listDelayedTaskVersionsReq: { delayedTaskId: historyTask.value.id, page: pageReq } });
    historyRows.value = result.rows ?? [];
    historyTotal.value = Number(result.page?.total ?? 0);
    historyAdjacentVersion.value = undefined;
    if (historyRows.value.length > 0 && historyPage.value * pageSize.value < historyTotal.value) {
      const nextPage = { page: String(historyPage.value + 1), size: String(pageSize.value) };
      const adjacentResult = taskKind.value === "scheduled"
        ? await adminSdk.scheduledTasks.listScheduledTaskVersions({ listScheduledTaskVersionsReq: { scheduledTaskId: historyTask.value.id, page: nextPage } })
        : await adminSdk.delayedTasks.listDelayedTaskVersions({ listDelayedTaskVersionsReq: { delayedTaskId: historyTask.value.id, page: nextPage } });
      historyAdjacentVersion.value = adjacentResult.rows?.[0];
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed"));
  } finally {
    historyLoading.value = false;
  }
}

function openTrigger(task: SchedulerTask) {
  triggerForm.value = { handlerName: task.handlerName || "", payload: taskPayload(task) || "{}", scheduledAt: undefined };
  triggerSchedulePickerOpen.value = false;
  triggerOpen.value = true;
}

function openRecordTrigger(record: SchedulerExecutionRecord) {
  triggerForm.value = { handlerName: record.taskHandlerName || "", payload: record.payload || "{}", scheduledAt: undefined };
  triggerSchedulePickerOpen.value = false;
  triggerOpen.value = true;
}

function confirmCancel(record: SchedulerExecutionRecord) {
  confirmation.value = { kind: "cancel", record };
  confirmationOpen.value = true;
}

async function loadAvailable(kind: SchedulerTaskKind) {
  try {
    const result = kind === "scheduled"
      ? await adminSdk.scheduledTasks.listAvailableScheduledTasks({ listAvailableScheduledTasksReq: {} })
      : await adminSdk.delayedTasks.listAvailableDelayedTasks({ listAvailableDelayedTasksReq: {} });
    available.value = result.rows ?? [];
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed"));
  }
}

async function loadTasks() {
  if (isRecordPage.value) return;
  const loadID = ++tableLoadID;
  loading.value = true;
  try {
    const pageReq = { page: String(page.value), size: String(pageSize.value) };
    const query = { title: applied.value.title.trim() || undefined, enabled: applied.value.enabled === all ? undefined : applied.value.enabled === "true" };
    const result = taskKind.value === "scheduled"
      ? await adminSdk.scheduledTasks.pageScheduledTasks({ pageScheduledTasksReq: { page: pageReq, query } })
      : await adminSdk.delayedTasks.pageDelayedTasks({ pageDelayedTasksReq: { page: pageReq, query } });
    if (loadID === tableLoadID) {
      tasks.value = result.rows ?? [];
      total.value = Number(result.page?.total ?? 0);
    }
  } catch (error) {
    if (loadID === tableLoadID) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed"));
  } finally {
    if (loadID === tableLoadID) loading.value = false;
  }
}

async function loadRecords() {
  if (!isRecordPage.value) return;
  const loadID = ++tableLoadID;
  loading.value = true;
  try {
    const pageReq = { page: String(recordPage.value), size: String(pageSize.value) };
    const status = appliedRecordFilters.value.status === all ? undefined : appliedRecordFilters.value.status as SchedulerExecutionRecord["status"];
    const triggerType = appliedRecordFilters.value.triggerType === all ? undefined : appliedRecordFilters.value.triggerType as SchedulerExecutionRecord["triggerType"];
    const timeRange = (range: DateRange) => {
      const normalized = { start: timestamp(range.start), end: timestamp(range.end) };
      return normalized.start || normalized.end ? normalized : undefined;
    };
    const durationRange = {
      start: appliedRecordFilters.value.durationMsFrom === null ? undefined : String(appliedRecordFilters.value.durationMsFrom),
      end: appliedRecordFilters.value.durationMsTo === null ? undefined : String(appliedRecordFilters.value.durationMsTo),
    };
    const query = {
      scheduledAtRange: timeRange(appliedRecordFilters.value.scheduledAtRange),
      durationMsRange: durationRange.start !== undefined || durationRange.end !== undefined ? durationRange : undefined,
      startedAtRange: timeRange(appliedRecordFilters.value.startedAtRange),
      finishedAtRange: timeRange(appliedRecordFilters.value.finishedAtRange),
    };
    const result = recordKind.value === "scheduled"
      ? await adminSdk.scheduledTasks.pageScheduledTaskExecutionRecords({
          pageScheduledTaskExecutionRecordsReq: {
            page: pageReq,
            query: { scheduledTaskId: appliedRecordFilters.value.taskId || undefined, status, triggerType, ...query },
          },
        })
      : await adminSdk.delayedTasks.pageDelayedTaskExecutionRecords({
          pageDelayedTaskExecutionRecordsReq: {
            page: pageReq,
            query: { delayedTaskId: appliedRecordFilters.value.taskId || undefined, status, triggerType, ...query },
          },
        });
    if (loadID === tableLoadID) {
      records.value = result.rows ?? [];
      recordTotal.value = Number(result.page?.total ?? 0);
    }
  } catch (error) {
    if (loadID === tableLoadID) toast.error(error instanceof Error ? error.message : t("directory.scheduler.loadFailed"));
  } finally {
    if (loadID === tableLoadID) loading.value = false;
  }
}

function calendarDateRange(range: DateRange): DateRange {
  return {
    start: range.start instanceof Date ? range.start : range.start?.date,
    end: range.end instanceof Date ? range.end : range.end?.date,
  };
}

function calendarDate(value: DateRange["start"]): Exclude<DateRange["start"], null> | undefined {
  return value instanceof Date ? value : value?.date;
}

function updateTriggerDate(value: DateRange["start"]) {
  const previous = triggerForm.value.scheduledAt;
  triggerForm.value.scheduledAt = value ? withSelectedTime(value, previous) ?? undefined : undefined;
}

function timestamp(value: DateRange["start"]) {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  const result = new Date(value.date);
  if (value.time) result.setHours(value.time.getHours(), value.time.getMinutes(), value.time.getSeconds(), value.time.getMilliseconds());
  return result;
}

function formatDateTimeRange(range: DateRange) {
  const format = (value: DateRange["start"]) => {
    const date = timestamp(value);
    return formatDateTime(date);
  };
  return `${format(range.start) || t("directory.scheduler.filterFrom")} – ${format(range.end) || t("directory.scheduler.filterTo")}`;
}

function formatDateTime(value?: Date) {
  return value?.toLocaleString(locale.value, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
}

function withSelectedTime(date: NonNullable<DateRange["start"]>, previous: DateRange["start"]) {
  const selectedDate = date instanceof Date ? date : date.date;
  const selectedTime = date instanceof Date ? undefined : date.time;
  const previousTime = previous instanceof Date ? undefined : previous?.time;
  const time = selectedTime || previousTime || new Date(2000, 0, 1);
  return {
    date: selectedDate,
    time: new Date(2000, 0, 1, time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds()),
  };
}

function updateRecordDateRange(key: "scheduledAtRange" | "startedAtRange" | "finishedAtRange", range: DateRange) {
  const previous = recordFilters.value[key];
  recordFilters.value[key] = {
    start: range.start ? withSelectedTime(range.start, previous.start) : null,
    end: range.end ? withSelectedTime(range.end, previous.end) : null,
  };
}

function searchTasks() {
  applied.value = { ...filters.value };
  if (page.value !== 1) page.value = 1;
  refreshRequest.value += 1;
}

function searchRecords() {
  appliedRecordFilters.value = {
    ...recordFilters.value,
    scheduledAtRange: { ...recordFilters.value.scheduledAtRange },
    startedAtRange: { ...recordFilters.value.startedAtRange },
    finishedAtRange: { ...recordFilters.value.finishedAtRange },
  };
  if (recordPage.value !== 1) recordPage.value = 1;
  refreshRequest.value += 1;
}

function resetTasks() {
  filters.value = { title: "", enabled: all };
  searchTasks();
}

function resetRecords() {
  recordFilters.value = {
    taskId: "",
    status: all,
    triggerType: all,
    scheduledAtRange: { start: null, end: null },
    durationMsFrom: null,
    durationMsTo: null,
    startedAtRange: { start: null, end: null },
    finishedAtRange: { start: null, end: null },
  };
  searchRecords();
}

async function saveTask() {
  if (!form.value.handlerName || !form.value.title.trim()) return;
  if (form.value.payload && !isValidJson(form.value.payload)) {
    toast.error("JSON 参数格式无效。");
    return;
  }
  editorSaving.value = true;
  try {
    const task = form.value;
    const id = task.id === "0" ? undefined : task.id;
    if (taskKind.value === "scheduled") {
      await adminSdk.scheduledTasks.upsertScheduledTask({
        upsertScheduledTaskReq: {
          id,
          handlerName: task.handlerName || undefined,
          title: task.title.trim(),
          description: task.description,
          enabled: task.enabled,
          cronSpec: task.cronSpec,
          payload: task.payload,
          timeoutSeconds: task.timeoutSeconds,
          allowOverlap: task.allowOverlap,
          maxAttempts: task.maxAttempts,
          misfirePolicy: task.misfirePolicy,
          staleAfterSeconds: task.staleAfterSeconds,
        },
      });
    } else {
      await adminSdk.delayedTasks.upsertDelayedTask({
        upsertDelayedTaskReq: {
          id,
          handlerName: task.handlerName || undefined,
          title: task.title.trim(),
          description: task.description,
          enabled: task.enabled,
          timeoutSeconds: task.timeoutSeconds,
          maxAttempts: task.maxAttempts,
          misfirePolicy: task.misfirePolicy,
          staleAfterSeconds: task.staleAfterSeconds,
        },
      });
    }
    editorOpen.value = false;
    toast.success(t("directory.scheduler.saveSuccess"));
    await loadTasks();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.scheduler.saveFailed"));
  } finally {
    editorSaving.value = false;
  }
}

function isValidJson(value: string) {
  try { JSON.parse(value); return true; } catch { return false; }
}

async function runTrigger() {
  if (!triggerForm.value.handlerName) return;
  if (!isValidJson(triggerForm.value.payload)) {
    toast.error("JSON 参数格式无效。");
    return;
  }
  triggerSaving.value = true;
  try {
    if (taskKind.value === "scheduled") {
      await adminSdk.scheduledTasks.triggerScheduledTask({
        triggerScheduledTaskReq: {
          handlerName: triggerForm.value.handlerName,
          payload: triggerForm.value.payload || "{}",
        },
      });
    } else if (triggerForm.value.scheduledAt) {
      await adminSdk.delayedTasks.scheduleDelayedTask({
        scheduleDelayedTaskReq: {
          handlerName: triggerForm.value.handlerName,
          payload: triggerForm.value.payload || "{}",
          scheduledAt: timestamp(triggerForm.value.scheduledAt)!,
        },
      });
    } else {
      await adminSdk.delayedTasks.triggerDelayedTask({
        triggerDelayedTaskReq: {
          handlerName: triggerForm.value.handlerName,
          payload: triggerForm.value.payload || "{}",
        },
      });
    }
    triggerOpen.value = false;
    toast.success(t("directory.scheduler.triggerSuccess"));
    recordPage.value = 1;
    await router.push(taskKind.value === "scheduled" ? "/scheduler/scheduled-task-records" : "/scheduler/delayed-task-records");
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.scheduler.operationFailed"));
  } finally {
    triggerSaving.value = false;
  }
}

async function runConfirmation() {
  if (!confirmation.value) return;
  confirming.value = true;
  try {
    const pending = confirmation.value;
    const id = pending.record.id;
    if (recordKind.value === "scheduled") {
      await adminSdk.scheduledTasks.cancelScheduledTaskExecution({ cancelScheduledTaskExecutionReq: { id } });
    } else {
      await adminSdk.delayedTasks.cancelDelayedTaskExecution({ cancelDelayedTaskExecutionReq: { id } });
    }
    toast.success(t("directory.scheduler.cancelSuccess"));
    confirmation.value = undefined;
    confirmationOpen.value = false;
    await loadRecords();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.scheduler.operationFailed"));
  } finally {
    confirming.value = false;
  }
}

onActivated(() => {
  active.value = true;
});
onDeactivated(() => {
  active.value = false;
  editorOpen.value = false;
  triggerOpen.value = false;
  historyOpen.value = false;
  confirmationOpen.value = false;
});
watch(view, () => {
  editorOpen.value = false;
  triggerOpen.value = false;
  historyOpen.value = false;
  confirmationOpen.value = false;
});
watch(tableRequestKey, (key) => {
  if (!key) return;
  if (isRecordPage.value) void loadRecords();
  else void loadTasks();
});
watch([historyPage, pageSize], () => {
  if (active.value && isSchedulerRoute.value && historyOpen.value) void loadVersionHistory();
});
</script>

<template>
  <section class="directory-page scheduler-page">
    <SCard v-if="!isRecordPage" class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form directory-filter-form--scheduler-config" @submit.prevent="searchTasks">
        <label>
          {{ t("directory.scheduler.taskName") }}
          <SInput v-model="filters.title" :placeholder="t('directory.scheduler.searchPlaceholder')" />
        </label>
        <label>
          {{ t("directory.scheduler.enabled") }}
          <SSelect :key="`${locale}-enabled`" v-model="filters.enabled" :items="enabledOptions" />
        </label>
        <div class="directory-filter-actions">
          <SButton type="button" variant="outline" @click="resetTasks">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>

    <SCard v-else class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form directory-filter-form--scheduler-records" @submit.prevent="searchRecords">
        <label>
          {{ t("directory.scheduler.taskId") }}
          <SInput v-model="recordFilters.taskId" inputmode="numeric" :placeholder="t('directory.scheduler.taskId')" />
        </label>
        <label>
          {{ t("directory.scheduler.status") }}
          <SSelect :key="`${locale}-record-status`" v-model="recordFilters.status" :items="statusOptions" />
        </label>
        <label>
          {{ t("directory.scheduler.triggerType") }}
          <SSelect :key="`${locale}-trigger-type`" v-model="recordFilters.triggerType" :items="triggerOptions" />
        </label>
        <div class="scheduler-record-range">
          <span>{{ t("directory.scheduler.scheduledAtRange") }}</span>
          <SPopover v-model:open="dateRangePickerOpen.scheduledAt" :show-arrow="false">
            <template #trigger>
              <SButton class="scheduler-date-range-trigger" variant="outline" :aria-label="t('directory.scheduler.scheduledAtRange')">
                <span>{{ formatDateTimeRange(recordFilters.scheduledAtRange) }}</span>
                <Icon icon="lucide:calendar" />
              </SButton>
            </template>
            <div class="scheduler-date-time-popup">
              <SDateRangeField v-model="recordFilters.scheduledAtRange" class="scheduler-date-time-field" :locale="locale" size="md" granularity="second" :hour-cycle="24" hide-time-zone />
              <SCalendarRange :model-value="calendarDateRange(recordFilters.scheduledAtRange)" :locale="locale" :number-of-months="1" @update:model-value="updateRecordDateRange('scheduledAtRange', $event)" />
              <div class="scheduler-date-time-actions"><SButton type="button" size="sm" @click="dateRangePickerOpen.scheduledAt = false">{{ t("directory.scheduler.confirmSelection") }}</SButton></div>
            </div>
          </SPopover>
        </div>
        <label class="scheduler-record-range">
          <span>{{ t("directory.scheduler.durationRange") }}</span>
          <div class="scheduler-record-range-inputs">
            <SInputNumber v-model="recordFilters.durationMsFrom" :min="0" :step="10" :placeholder="t('directory.scheduler.filterFrom')" :aria-label="t('directory.scheduler.durationRange') + ' ' + t('directory.scheduler.filterFrom')" />
            <SInputNumber v-model="recordFilters.durationMsTo" :min="0" :step="10" :placeholder="t('directory.scheduler.filterTo')" :aria-label="t('directory.scheduler.durationRange') + ' ' + t('directory.scheduler.filterTo')" />
          </div>
        </label>
        <div class="scheduler-record-range">
          <span>{{ t("directory.scheduler.startedAtRange") }}</span>
          <SPopover v-model:open="dateRangePickerOpen.startedAt" :show-arrow="false">
            <template #trigger>
              <SButton class="scheduler-date-range-trigger" variant="outline" :aria-label="t('directory.scheduler.startedAtRange')">
                <span>{{ formatDateTimeRange(recordFilters.startedAtRange) }}</span>
                <Icon icon="lucide:calendar" />
              </SButton>
            </template>
            <div class="scheduler-date-time-popup">
              <SDateRangeField v-model="recordFilters.startedAtRange" class="scheduler-date-time-field" :locale="locale" size="md" granularity="second" :hour-cycle="24" hide-time-zone />
              <SCalendarRange :model-value="calendarDateRange(recordFilters.startedAtRange)" :locale="locale" :number-of-months="1" @update:model-value="updateRecordDateRange('startedAtRange', $event)" />
              <div class="scheduler-date-time-actions"><SButton type="button" size="sm" @click="dateRangePickerOpen.startedAt = false">{{ t("directory.scheduler.confirmSelection") }}</SButton></div>
            </div>
          </SPopover>
        </div>
        <div class="scheduler-record-range">
          <span>{{ t("directory.scheduler.finishedAtRange") }}</span>
          <SPopover v-model:open="dateRangePickerOpen.finishedAt" :show-arrow="false">
            <template #trigger>
              <SButton class="scheduler-date-range-trigger" variant="outline" :aria-label="t('directory.scheduler.finishedAtRange')">
                <span>{{ formatDateTimeRange(recordFilters.finishedAtRange) }}</span>
                <Icon icon="lucide:calendar" />
              </SButton>
            </template>
            <div class="scheduler-date-time-popup">
              <SDateRangeField v-model="recordFilters.finishedAtRange" class="scheduler-date-time-field" :locale="locale" size="md" granularity="second" :hour-cycle="24" hide-time-zone />
              <SCalendarRange :model-value="calendarDateRange(recordFilters.finishedAtRange)" :locale="locale" :number-of-months="1" @update:model-value="updateRecordDateRange('finishedAtRange', $event)" />
              <div class="scheduler-date-time-actions"><SButton type="button" size="sm" @click="dateRangePickerOpen.finishedAt = false">{{ t("directory.scheduler.confirmSelection") }}</SButton></div>
            </div>
          </SPopover>
        </div>
        <div class="directory-filter-actions">
          <SButton type="button" variant="outline" @click="resetRecords">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>

    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t(titleKey) }}</h2>
        <SButton v-if="!isRecordPage && canSave" size="sm" @click="openEditor()">
          <Icon icon="lucide:plus" />{{ t("common.create") }}
        </SButton>
      </div>
      <DirectoryTableSkeleton v-if="loading" :columns="isRecordPage ? 8 : taskKind === 'scheduled' ? 6 : 5" />
      <STable
        v-else-if="!isRecordPage"
        :data="tasks"
        :columns="taskColumns"
        :content-props="tableContentProps"
        :row-key="(row) => row.id || ''"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        virtual
        :estimate-size="44"
        :virtualizer-options="tableVirtualizerOptions"
        height="100%"
        :aria-busy="loading"
      />
      <STable
        v-else
        :data="records"
        :columns="recordColumns"
        :content-props="tableContentProps"
        :row-key="(row) => row.id || ''"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        virtual
        :estimate-size="44"
        :virtualizer-options="tableVirtualizerOptions"
        height="100%"
        :aria-busy="loading"
      />
      <DirectoryPagination
        v-if="!isRecordPage"
        v-model:page="page"
        :total="total"
        :page-count="pageCount"
        :range-start="rangeStart"
        :range-end="rangeEnd"
        :disabled="loading"
        @page-size-change="page = 1"
      />
      <DirectoryPagination
        v-else
        v-model:page="recordPage"
        :total="recordTotal"
        :page-count="recordPageCount"
        :range-start="recordRangeStart"
        :range-end="recordRangeEnd"
        :disabled="loading"
        @page-size-change="recordPage = 1"
      />
    </SCard>

    <SDialog
      v-model:open="editorOpen"
      :title="editing ? t('directory.scheduler.edit') : t('common.create')"
      size="lg"
      :ui="{
        popup: 'flex h-[min(720px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[840px] flex-col',
        content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <form id="scheduler-task-form" class="grid min-h-0 flex-1 grid-cols-1 content-start gap-x-5 gap-y-4 overflow-y-auto sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center" @submit.prevent="saveTask">
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.handler") }}</span>
          <SSelect v-model="selectedHandler" :items="taskHandlerOptions" :disabled="Boolean(editing)" />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.taskName") }}</span>
          <SInput v-model="form.title" required :maxlength="128" />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.descriptionLabel") }}</span>
          <SInput v-model="form.description" :maxlength="512" />
        </label>
        <label v-if="taskKind === 'scheduled'" class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.cron") }}</span>
          <SInput v-model="form.cronSpec" required />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.timeout") }}</span>
          <SInputNumber v-model="form.timeoutSeconds" :min="1" :max="86400" :step="1" required />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.attempts") }}</span>
          <SInputNumber v-model="form.maxAttempts" :min="1" :max="100" :step="1" required />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.misfire") }}</span>
          <SSelect v-model="form.misfirePolicy" :items="misfireOptions" />
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid sm:items-center">
          <span>{{ t("directory.scheduler.staleAfter") }}</span>
          <SInputNumber v-model="form.staleAfterSeconds" :min="1" :max="604800" :step="1" />
        </label>
        <label v-if="taskKind === 'scheduled'" class="flex min-h-10 items-center gap-3 text-sm sm:col-span-2 sm:pl-[180px]">
          <SCheckbox v-model="form.allowOverlap" />{{ t("directory.scheduler.overlap") }}
        </label>
        <label class="flex min-h-10 items-center gap-3 text-sm sm:col-span-2 sm:pl-[180px]">
          <SCheckbox v-model="form.enabled" />{{ t("common.enabled") }}
        </label>
        <label v-if="taskKind === 'scheduled'" class="grid gap-2 text-sm sm:col-span-2 sm:grid-cols-subgrid">
          <span>{{ t("directory.scheduler.payload") }}</span>
          <STextarea v-model="form.payload" :rows="6" resize="vertical" spellcheck="false" class="sm:col-start-2" />
        </label>
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton form="scheduler-task-form" type="submit" :loading="editorSaving">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>

    <SDialog
      v-model:open="triggerOpen"
      :title="t('directory.scheduler.trigger')"
      size="lg"
      :ui="{
        popup: 'w-[calc(100vw-2rem)] max-w-[720px]',
        content: 'p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <form id="scheduler-trigger-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="runTrigger">
        <label class="grid gap-2 text-sm">
          <span>{{ t("directory.scheduler.handler") }}</span>
          <SInput v-model="triggerForm.handlerName" disabled />
        </label>
        <label v-if="taskKind === 'delayed'" class="grid gap-2 text-sm">
          <span>{{ t("directory.scheduler.scheduleAt") }}</span>
          <SPopover v-model:open="triggerSchedulePickerOpen" :show-arrow="false">
            <template #trigger>
              <SButton class="scheduler-date-range-trigger" variant="outline" :aria-label="t('directory.scheduler.scheduleAt')">
                <span>{{ formatDateTime(timestamp(triggerForm.scheduledAt)) || t("directory.scheduler.scheduleAt") }}</span>
                <Icon icon="lucide:calendar" />
              </SButton>
            </template>
            <div class="scheduler-date-time-popup scheduler-date-time-popup--single">
              <SDateField v-model="triggerForm.scheduledAt" class="scheduler-date-time-field" :locale="locale" size="md" granularity="second" :hour-cycle="24" hide-time-zone />
              <SCalendar :model-value="calendarDate(triggerForm.scheduledAt)" :locale="locale" @update:model-value="updateTriggerDate" />
              <div class="scheduler-date-time-actions"><SButton type="button" size="sm" @click="triggerSchedulePickerOpen = false">{{ t("directory.scheduler.confirmSelection") }}</SButton></div>
            </div>
          </SPopover>
        </label>
        <label class="grid gap-2 text-sm sm:col-span-2">
          <span>{{ t("directory.scheduler.payload") }}</span>
          <STextarea v-model="triggerForm.payload" :rows="7" resize="vertical" spellcheck="false" />
        </label>
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="triggerSaving" @click="triggerOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton form="scheduler-trigger-form" type="submit" :loading="triggerSaving">{{ triggerForm.scheduledAt ? t("directory.scheduler.schedule") : t("directory.scheduler.trigger") }}</SButton>
      </template>
    </SDialog>

    <SDialog
      v-model:open="historyOpen"
      :title="t('directory.scheduler.historyTitle', { name: historyTask?.title || '' })"
      size="xl"
      :ui="{
        popup: 'flex h-[min(760px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[1400px] flex-col',
        content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <p v-if="historyRows.length === 0 && !historyLoading" class="scheduler-empty">{{ t("directory.scheduler.noHistory") }}</p>
      <STable v-else :data="historyRows" :columns="historyColumns" :content-props="tableContentProps" :row-key="(version) => version.version || version.id || ''" class="directory-table" variant="simple" size="sm" :bordered="false" :rounded="false" />
      <DirectoryPagination v-if="historyTotal > 0" v-model:page="historyPage" :total="historyTotal" :page-count="historyPageCount" :range-start="historyRangeStart" :range-end="historyRangeEnd" :disabled="historyLoading" />
      <template #footer>
        <SButton variant="outline" @click="historyOpen = false">{{ t("common.cancel") }}</SButton>
      </template>
    </SDialog>

    <SDialog v-model:open="confirmationOpen" :title="t('directory.scheduler.cancelExecution')">
      <p class="text-sm text-muted-foreground">
        {{ t("directory.scheduler.confirmCancel", { id: confirmation?.record?.id || 0 }) }}
      </p>
      <template #footer>
        <SButton variant="outline" @click="confirmationOpen = false; confirmation = undefined">{{ t("common.cancel") }}</SButton>
        <SButton type="button" color="destructive" :loading="confirming" @click="runConfirmation">{{ t("directory.scheduler.cancelExecution") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>

<style scoped>
.scheduler-page {
  min-width: 0;
}

.scheduler-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.scheduler-heading h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
}

.scheduler-heading p {
  margin: 4px 0 0;
  color: var(--muted-foreground);
  font-size: 13px;
}

.scheduler-json-view {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

:global(.scheduler-history-changed) {
  color: hsl(var(--foreground));
  font-weight: 600;
}

:global(td:has(> .scheduler-history-changed)) {
  background: color-mix(in srgb, hsl(var(--warning)) 16%, hsl(var(--card)));
}

.scheduler-json-view {
  max-height: 280px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--muted);
  padding: 12px;
}

.scheduler-detail {
  min-width: 0;
  margin: 0;
  border-bottom: 1px solid var(--border);
  padding: 0 0 10px;
}

.scheduler-detail dt {
  color: var(--muted-foreground);
  font-size: 12px;
}

.scheduler-detail dd {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
  font-size: 13px;
}

.scheduler-empty {
  padding: 24px;
  color: var(--muted-foreground);
  text-align: center;
  font-size: 13px;
}

@media (max-width: 640px) {
  .scheduler-heading {
    align-items: flex-start;
  }

  .scheduler-heading p {
    max-width: 38ch;
  }
}
</style>
