<script setup lang="ts">
import { computed, h, onDeactivated, ref, watch } from "vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminSdk } from "@/services/admin-sdk";
import { mapApi } from "@/shared/admin-models";
import type { Api } from "@/shared/types";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";

defineOptions({ name: "ApisPage" });

const allFilter = "__all__";
const { t, locale } = useI18n();
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const preferences = usePreferencesStore();
const rows = ref<Api[]>([]);
const loading = ref(false);
const listRequest = createLatestRequest();
const filters = ref({ name: "", authorization: allFilter, active: allFilter });
const applied = ref({ ...filters.value });
const page = ref(1);
const total = ref(0);
const selectedIDs = ref(new Set<number>());
const deleteOpen = ref(false);
onDeactivated(() => {
  listRequest.invalidate();
  loading.value = false;
  deleteOpen.value = false;
});
const deletingIDs = ref<number[]>([]);
const deleting = ref(false);

const required = computed(() => [
  { label: t("common.all"), value: allFilter },
  { label: t("common.required"), value: "true" },
  { label: t("common.notRequired"), value: "false" },
]);
const states = computed(() => [
  { label: t("common.allStatus"), value: allFilter },
  { label: t("common.enabled"), value: "true" },
  { label: t("common.disabled"), value: "false" },
]);
const pageSize = computed(() => preferences.settings.pageSize);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const deletableRows = computed(() => rows.value.filter((row) => !row.active));
const selectedCount = computed(() => selectedIDs.value.size);
const pageSelectionState = computed<boolean | "indeterminate">(() => {
  const selected = deletableRows.value.filter((row) => selectedIDs.value.has(row.id)).length;
  if (selected === 0) return false;
  return selected === deletableRows.value.length ? true : "indeterminate";
});
const columns = computed<TableColumn<Api>[]>(() => [
  {
    id: "selection",
    type: "selection",
    size: 48,
    minSize: 48,
    maxSize: 80,
    fixed: "start",
    resizable: true,
  },
  {
    accessorKey: "name",
    header: t("directory.apis.apiDescription"),
    minSize: 180,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.name, "font-600"),
  },
  {
    accessorKey: "operation_code",
    header: t("directory.apis.operationCode"),
    size: 460,
    minSize: 240,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.operation_code),
  },
  {
    accessorKey: "authorization_required",
    header: t("directory.apis.authorization"),
    size: 170,
    minSize: 150,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        {
          color: row.original.authorization_required ? "warning" : "primary",
          variant: "soft",
        },
        () => (row.original.authorization_required ? t("common.required") : t("common.notRequired")),
      ),
  },
  {
    accessorKey: "active",
    header: t("common.status"),
    size: 140,
    minSize: 120,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        {
          color: row.original.active ? "success" : "destructive",
          variant: "soft",
        },
        () => (row.original.active ? t("common.enabled") : t("common.disabled")),
      ),
  },
  {
    id: "actions",
    accessorFn: (row) => row.id,
    header: t("common.actions"),
    size: 80,
    minSize: 80,
    fixed: "end",
    resizable: true,
    cell: ({ row }) =>
      h("div", { class: "flex items-center justify-start gap-2" }, [
        row.original.active
          ? h("span", { class: "text-muted-foreground" }, "-")
          : h(
              SButton,
              { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmDelete([row.original.id]) },
              () => t("common.delete"),
            ),
      ]),
  },
]);

async function load() {
  const requestID = listRequest.begin();
  loading.value = true;
  try {
    const result = await adminSdk.apis.pageAPIs({
      pageAPIsReq: {
        page: { page: String(page.value), size: String(pageSize.value) },
        realm: "LOGIN_REALM_BBS_ADMIN",
        active: applied.value.active === allFilter ? undefined : applied.value.active === "true",
        authorizationRequired: applied.value.authorization === allFilter ? undefined : applied.value.authorization === "true",
        name: applied.value.name.trim() || undefined,
      },
    });
    if (listRequest.isCurrent(requestID)) {
      rows.value = (result.rows ?? []).map(mapApi);
      total.value = Number(result.page?.total ?? 0);
      for (const row of rows.value) {
        if (row.active) selectedIDs.value.delete(row.id);
      }
    }
  } catch (error) {
    if (listRequest.isCurrent(requestID)) toast.error(error instanceof Error ? error.message : "加载 API 目录失败。");
  } finally {
    if (listRequest.isCurrent(requestID)) loading.value = false;
  }
}

function search() {
  selectedIDs.value.clear();
  applied.value = { ...filters.value };
  if (page.value === 1) void load();
  else page.value = 1;
}

function toggleSelection(row: Api, selected: boolean) {
  if (row.active) return;
  const next = new Set(selectedIDs.value);
  if (selected) next.add(row.id);
  else next.delete(row.id);
  selectedIDs.value = next;
}

function togglePageSelection(selected: boolean) {
  const next = new Set(selectedIDs.value);
  for (const row of deletableRows.value) {
    if (selected) next.add(row.id);
    else next.delete(row.id);
  }
  selectedIDs.value = next;
}

function confirmDelete(ids: number[]) {
  deletingIDs.value = ids;
  deleteOpen.value = true;
}

async function deleteApis() {
  if (deletingIDs.value.length === 0) return;
  deleting.value = true;
  try {
    const ids = [...deletingIDs.value];
    await adminSdk.apis.deleteAPIs({
      deleteAPIsReq: { realm: "LOGIN_REALM_BBS_ADMIN", ids: ids.map(String) },
    });
    deleteOpen.value = false;
    deletingIDs.value = [];
    for (const id of ids) selectedIDs.value.delete(id);
    toast.success(t("directory.apis.deleteSuccess"));
    const remainingRows = rows.value.filter((row) => !ids.includes(row.id));
    if (remainingRows.length === 0 && page.value > 1) page.value -= 1;
    else await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t("directory.apis.deleteFailed"));
  } finally {
    deleting.value = false;
  }
}

function reset() {
  filters.value = { name: "", authorization: allFilter, active: allFilter };
  search();
}

watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("directory.apis.apiDescription") }}
          <SInput v-model="filters.name" :placeholder="t('directory.apis.keywordPlaceholder')" />
        </label>
        <label>
          {{ t("directory.apis.authorization") }}
          <SSelect :key="`${locale}-authorization`" v-model="filters.authorization" :items="required" />
        </label>
        <label>
          {{ t("common.status") }}
          <SSelect :key="`${locale}-status`" v-model="filters.active" :items="states" />
        </label>
        <div class="directory-filter-actions">
          <SButton type="button" variant="outline" @click="reset">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.apis.listTitle") }}</h2>
        <div class="flex items-center gap-3">
          <span v-if="selectedCount" class="text-sm text-muted-foreground">
            {{ t("directory.apis.selectedCount", { count: selectedCount }) }}
          </span>
          <SButton
            v-if="selectedCount"
            size="sm"
            variant="outline"
            color="destructive"
            :disabled="loading || deleting"
            @click="confirmDelete([...selectedIDs])"
          >
            {{ t("directory.apis.deleteSelected") }}
          </SButton>
        </div>
      </div>
      <STable
        :data="rows"
        :columns="columns"
        :content-props="tableContentProps"
        :row-key="(row) => row.id"
        class="directory-table"
        variant="simple"
        size="sm"
        :bordered="false"
        :rounded="false"
        height="100%"
      >
        <template #header-selection>
          <SCheckbox
            :model-value="pageSelectionState"
            :disabled="deletableRows.length === 0"
            :control-props="{ 'aria-label': t('directory.apis.selectPage') }"
            class="directory-selection-checkbox"
            @update:model-value="togglePageSelection($event === true)"
          />
        </template>
        <template #selection="{ row }">
          <SCheckbox
            :model-value="selectedIDs.has(row.id)"
            :disabled="row.active"
            :control-props="{ 'aria-label': t('directory.apis.selectApi', { name: row.name }) }"
            class="directory-selection-checkbox"
            @update:model-value="toggleSelection(row, $event === true)"
          />
        </template>
      </STable>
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
    <SDialog v-model:open="deleteOpen" :title="t('common.confirmDelete')">
      <p class="text-sm text-muted-foreground">
        {{ t("directory.apis.deleteConfirm", { count: deletingIDs.length }) }}
      </p>
      <template #footer>
        <SButton variant="outline" :disabled="deleting" @click="deleteOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton color="destructive" :loading="deleting" @click="deleteApis">{{ t("common.delete") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>
