<script setup lang="ts">
import { computed, h, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STabs, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminPermissionTitle } from "@/router/admin-pages";
import { adminSdk } from "@/services/admin-sdk";
import { mapApi, mapPermission } from "@/shared/admin-models";
import { LOGIN_REALM, type LoginRealm, type Api, type Permission, type PermissionBase } from "@/shared/types";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";
import {
  flattenPermissionTree,
  permissionCheckState,
  togglePermissionSubtree,
  type PermissionTreeRow,
} from "./permission-tree";

defineOptions({ name: "PermissionsPage" });

const allType = "__all__";
const noParent = 0;
const { t, locale } = useI18n();
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const preferences = usePreferencesStore();
const rows = ref<Permission[]>([]);
const collapsedPermissionIDs = ref(new Set<number>());
const directoryPermissions = ref<Permission[]>([]);
const directoryApis = ref<Api[]>([]);
const loading = ref(false);
const listRequest = createLatestRequest();
const filters = ref({ realm: LOGIN_REALM.BBS_ADMIN as LoginRealm, type: allType, route: "", enabled: allType });
const applied = ref({ ...filters.value });
const directoryRealm = ref<LoginRealm>();
const page = ref(1);
const total = ref(0);
const selectedPermissionIDs = ref<number[]>([]);
const editorOpen = ref(false);
const editorSaving = ref(false);
const editingPermission = ref<Permission>();
const permissionForm = ref<Permission>(newPermission());
const selectedApiIDs = ref<number[]>([]);
const editorTab = ref<"details" | "apis">("details");
const apiSearch = ref("");
const apiStatusFilter = ref<"all" | "active" | "inactive">("all");
const apiBindingFilter = ref<"all" | "selected" | "unselected">("all");
const editorDirectoryLoading = ref(false);
const deleteOpen = ref(false);
const deletingPermission = ref<PermissionBase>();
const deleting = ref(false);
onDeactivated(() => {
  listRequest.invalidate();
  loading.value = false;
  editorOpen.value = false;
  deleteOpen.value = false;
});

const types = computed(() => [
  { label: t("directory.permissions.rootMenu"), value: "root_menu" },
  { label: t("directory.permissions.menu"), value: "menu" },
  { label: t("directory.permissions.button"), value: "button" },
]);
const typeLabel = computed(() => ({
  root_menu: t("directory.permissions.rootMenu"),
  menu: t("directory.permissions.menu"),
  button: t("directory.permissions.button"),
}));
const filterTypes = computed(() => [{ label: t("common.all"), value: allType }, ...types.value]);
const statusOptions = computed(() => [
  { label: t("common.allStatus"), value: allType },
  { label: t("common.enabled"), value: "true" },
  { label: t("common.disabled"), value: "false" },
]);
const realmOptions = computed(() => [
  { label: t("directory.realms.bbs"), value: LOGIN_REALM.BBS },
  { label: t("directory.realms.bbsAdmin"), value: LOGIN_REALM.BBS_ADMIN },
]);
const parentOptions = computed(() => [
  { label: t("directory.permissions.noParent"), value: noParent },
  ...flattenPermissionTree(directoryPermissions.value)
    .filter(
      ({ permission }) =>
        permission.id !== permissionForm.value.id &&
        (permissionForm.value.type === "menu" ? permission.type === "root_menu" : permission.type === "menu"),
    )
    .map(({ permission, depth }) => ({
      label: `${" ".repeat(depth * 2)}${adminPermissionTitle(permission.route)} (${typeLabel.value[permission.type]})`,
      value: permission.id,
    })),
]);
const apiOptions = computed(() =>
  directoryApis.value.map((api) => ({
    id: api.id,
    label: api.name || api.operation_code,
    operationCode: api.operation_code,
    active: api.active,
    authorizationRequired: api.authorization_required,
    selected: selectedApiIDs.value.includes(api.id),
    disabled: !(api.active && api.authorization_required) && !selectedApiIDs.value.includes(api.id),
  })),
);
const editorTabs = computed(() => [
  { value: "details", label: t("directory.permissions.detailsTab") },
  { value: "apis", label: `${t("directory.permissions.apiBindingTab")} (${selectedApiIDs.value.length})` },
]);
const apiStatusOptions = computed(() => [
  { label: t("directory.permissions.allApiStatuses"), value: "all" },
  { label: t("common.enabled"), value: "active" },
  { label: t("common.disabled"), value: "inactive" },
]);
const apiBindingOptions = computed(() => [
  { label: t("directory.permissions.allBindingStates"), value: "all" },
  { label: t("directory.permissions.selectedOnly"), value: "selected" },
  { label: t("directory.permissions.unselectedOnly"), value: "unselected" },
]);
const filteredApiOptions = computed(() => {
  const query = apiSearch.value.trim().toLocaleLowerCase();
  return apiOptions.value.filter((api) => {
    const matchesSearch = !query || `${api.label} ${api.operationCode}`.toLocaleLowerCase().includes(query);
    const matchesStatus = apiStatusFilter.value === "all" || (apiStatusFilter.value === "active" ? api.active : !api.active);
    const matchesBinding = apiBindingFilter.value === "all" || (apiBindingFilter.value === "selected" ? api.selected : !api.selected);
    return matchesSearch && matchesStatus && matchesBinding;
  });
});
const visibleSelectableApiIDs = computed(() =>
  filteredApiOptions.value.filter((api) => api.active && api.authorizationRequired).map((api) => api.id),
);
const visibleUnselectedApiCount = computed(() =>
  visibleSelectableApiIDs.value.filter((id) => !selectedApiIDs.value.includes(id)).length,
);
const pageSize = computed(() => preferences.settings.pageSize);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const tableRows = computed(() => flattenPermissionTree(rows.value, collapsedPermissionIDs.value));
const currentPagePermissionIDs = computed(() => flattenPermissionTree(rows.value).map(({ permission }) => permission.id));
const selectedPermissionIDSet = computed(() => new Set(selectedPermissionIDs.value));
const pageSelectionState = computed<boolean | "indeterminate">(() => {
  const selectedCount = currentPagePermissionIDs.value.filter((id) => selectedPermissionIDSet.value.has(id)).length;
  if (selectedCount === 0) return false;
  return selectedCount === currentPagePermissionIDs.value.length ? true : "indeterminate";
});
const selectedPermissionCount = computed(() => selectedPermissionIDs.value.length);
const columns = computed<TableColumn<PermissionTreeRow>[]>(() => [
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
    id: "realm",
    accessorFn: (row) => row.permission.realm,
    header: t("directory.realms.label"),
    size: 150,
    minSize: 150,
    resizable: true,
    cell: ({ row }) => directoryTableText(t(row.original.permission.realm === LOGIN_REALM.BBS ? "directory.realms.bbs" : "directory.realms.bbsAdmin")),
  },
  {
    id: "permission",
    accessorFn: (row) => row.permission.route,
    header: t("directory.permissions.permission"),
    size: 180,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => {
      const item = row.original;
      const toggle = item.hasChildren
        ? h(
            SButton,
            {
              type: "button",
              size: "sm",
              variant: "ghost",
              class: "h-7 w-7 p-0",
              "aria-label": item.expanded ? t("common.collapse") : t("common.expand"),
              onClick: () => togglePermissionTree(item.permission.id),
            },
            () => h(Icon, { icon: item.expanded ? "lucide:chevron-down" : "lucide:chevron-right" }),
          )
        : h("span", { class: "inline-block h-7 w-7" });
      return h("div", { class: "flex min-w-0 items-center gap-1", style: { paddingInlineStart: `${item.depth * 22}px` } }, [
        toggle,
        h("span", { class: "directory-table-cell-text font-600" }, adminPermissionTitle(item.permission.route)),
      ]);
    },
  },
  {
    id: "type",
    accessorFn: (row) => row.permission.type,
    header: t("common.type"),
    size: 130,
    minSize: 125,
    resizable: true,
    cell: ({ row }) => directoryTableText(typeLabel.value[row.original.permission.type]),
  },
  {
    id: "route",
    accessorFn: (row) => row.permission.route,
    header: t("directory.permissions.route"),
    size: 250,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.permission.route),
  },
  {
    id: "description",
    accessorFn: (row) => row.permission.description,
    header: t("directory.permissions.descriptionLabel"),
    size: 220,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.permission.description),
  },
  {
    id: "status",
    accessorFn: (row) => row.permission.enabled,
    header: t("common.status"),
    size: 120,
    minSize: 120,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        { color: row.original.permission.enabled ? "success" : "destructive", variant: "soft" },
        () => (row.original.permission.enabled ? t("common.enabled") : t("common.disabled")),
      ),
  },
  {
    id: "actions",
    accessorFn: (row) => row.permission.id,
    header: t("common.actions"),
    size: 144,
    minSize: 144,
    fixed: "end",
    resizable: true,
    cell: ({ row }) =>
      h("div", { class: "flex items-center justify-start gap-2" }, [
        h(SButton, { size: "sm", variant: "outline", onClick: () => editPermission(row.original.permission) }, () => t("common.edit")),
        h(
          SButton,
          { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmDelete(row.original.permission) },
          () => t("common.delete"),
        ),
      ]),
  },
]);

function togglePermissionTree(permissionID: number) {
  const collapsed = new Set(collapsedPermissionIDs.value);
  if (collapsed.has(permissionID)) collapsed.delete(permissionID);
  else collapsed.add(permissionID);
  collapsedPermissionIDs.value = collapsed;
}

function togglePermissionSelection(permissionID: number, checked: boolean) {
  selectedPermissionIDs.value = togglePermissionSubtree(
    directoryPermissions.value,
    selectedPermissionIDs.value,
    permissionID,
    checked,
  );
}

function togglePageSelection(checked: boolean) {
  const next = new Set(selectedPermissionIDs.value);
  for (const id of currentPagePermissionIDs.value) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  selectedPermissionIDs.value = [...next];
}

function clearPermissionSelection() {
  selectedPermissionIDs.value = [];
}

function newPermission(): Permission {
  return {
    id: 0,
    realm: applied.value.realm,
    description: "",
    type: "menu",
    parent_id: noParent,
    route: "",
    icon: "",
    sort: 0,
    enabled: true,
    api_ids: [],
  };
}

async function refreshDirectories(realm: LoginRealm) {
  const [permissions, apis] = await Promise.all([
    adminSdk.permissions.pagePermissions({ pagePermissionsReq: { realm, page: { page: "1", size: "1000" } } }),
    adminSdk.apis.pageAPIs({ pageAPIsReq: { realm, page: { page: "1", size: "1000" } } }),
  ]);
  directoryPermissions.value = (permissions.rows ?? []).map(mapPermission);
  directoryApis.value = (apis.rows ?? []).map(mapApi);
  directoryRealm.value = realm;
}

async function load() {
  const requestID = listRequest.begin();
  loading.value = true;
  try {
    const directoryRequest = directoryRealm.value === applied.value.realm ? undefined : refreshDirectories(applied.value.realm);
    const result = await adminSdk.permissions.pagePermissions({
      pagePermissionsReq: {
        realm: applied.value.realm,
        route: applied.value.route.trim() || undefined,
        page: { page: String(page.value), size: String(pageSize.value) },
        type: applied.value.type === allType ? undefined : applied.value.type as Permission["type"],
        enabled: applied.value.enabled === allType ? undefined : applied.value.enabled === "true",
      },
    });
    await directoryRequest;
    if (listRequest.isCurrent(requestID)) {
      rows.value = (result.rows ?? []).map(mapPermission);
      collapsedPermissionIDs.value = new Set();
      total.value = Number(result.page?.total ?? 0);
    }
  } catch (error) {
    if (listRequest.isCurrent(requestID)) toast.error(error instanceof Error ? error.message : "加载权限目录失败。");
  } finally {
    if (listRequest.isCurrent(requestID)) loading.value = false;
  }
}

function search() {
  clearPermissionSelection();
  applied.value = { ...filters.value };
  if (page.value === 1) void load();
  else page.value = 1;
}

function reset() {
  filters.value = { realm: LOGIN_REALM.BBS_ADMIN, type: allType, route: "", enabled: allType };
  search();
}

async function createPermission() {
  editingPermission.value = undefined;
  permissionForm.value = newPermission();
  selectedApiIDs.value = [];
  resetApiBrowser();
  editorTab.value = "details";
  editorOpen.value = true;
  await ensureEditorDirectories(permissionForm.value.realm);
}

async function editPermission(permission: PermissionBase) {
  editingPermission.value = permission;
  permissionForm.value = { ...permission, parent_id: permission.parent_id || noParent };
  selectedApiIDs.value = [...(permission.api_ids || [])];
  resetApiBrowser();
  editorTab.value = "details";
  editorOpen.value = true;
  await ensureEditorDirectories(permission.realm);
}

function toggleApi(apiID: number, checked: boolean) {
  selectedApiIDs.value = checked
    ? [...new Set([...selectedApiIDs.value, apiID])]
    : selectedApiIDs.value.filter((id) => id !== apiID);
}

function selectVisibleApis() {
  selectedApiIDs.value = [...new Set([...selectedApiIDs.value, ...visibleSelectableApiIDs.value])];
}

function clearApiSelection() {
  selectedApiIDs.value = [];
}

function resetApiBrowser() {
  apiSearch.value = "";
  apiStatusFilter.value = "all";
  apiBindingFilter.value = "all";
}

async function ensureEditorDirectories(realm: LoginRealm) {
  if (directoryRealm.value === realm) return;
  editorDirectoryLoading.value = true;
  try {
    await refreshDirectories(realm);
  } catch (error) {
    directoryPermissions.value = [];
    directoryApis.value = [];
    directoryRealm.value = undefined;
    toast.error(error instanceof Error ? error.message : t("directory.permissions.loadApisFailed"));
  } finally {
    editorDirectoryLoading.value = false;
  }
}

async function savePermission() {
  const route = permissionForm.value.route.trim();
  if (!route) {
    editorTab.value = "details";
    toast.error(t("directory.permissions.routeRequired"));
    return;
  }
  if (permissionForm.value.type !== "root_menu" && !permissionForm.value.parent_id) {
    editorTab.value = "details";
    toast.error(t("directory.permissions.parentRequired"));
    return;
  }

  editorSaving.value = true;
  try {
    const parentID = permissionForm.value.type === "root_menu" ? undefined : permissionForm.value.parent_id || undefined;
    await adminSdk.permissions.upsertPermission({
      upsertPermissionReq: {
        id: String(permissionForm.value.id),
        realm: permissionForm.value.realm,
        description: permissionForm.value.description?.trim() || undefined,
        type: permissionForm.value.type,
        parentId: parentID === undefined ? undefined : String(parentID),
        route,
        icon: permissionForm.value.icon?.trim(),
        sort: Number(permissionForm.value.sort) || 0,
        enabled: permissionForm.value.enabled,
        apiIds: selectedApiIDs.value.map(String),
      },
    });
    editorOpen.value = false;
    toast.success(t("directory.permissions.saveSuccess"));
    await refreshDirectories(permissionForm.value.realm);
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "保存权限失败。");
  } finally {
    editorSaving.value = false;
  }
}

function confirmDelete(permission: PermissionBase) {
  deletingPermission.value = permission;
  deleteOpen.value = true;
}

async function deletePermission() {
  if (!deletingPermission.value) return;

  deleting.value = true;
  try {
    await adminSdk.permissions.deletePermission({
      deletePermissionReq: { id: String(deletingPermission.value.id), realm: deletingPermission.value.realm },
    });
    deleteOpen.value = false;
    clearPermissionSelection();
    toast.success(t("directory.permissions.deleteSuccess"));
    await refreshDirectories(deletingPermission.value.realm);
    if (rows.value.length === 1 && page.value > 1) page.value -= 1;
    else await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "删除权限失败。");
  } finally {
    deleting.value = false;
  }
}

watch(
  () => permissionForm.value.type,
  (type) => {
    if (type === "root_menu") permissionForm.value.parent_id = noParent;
  },
);
watch(
  () => permissionForm.value.realm,
  (realm) => {
    if (!editorOpen.value || !realm || realm === directoryRealm.value) return;
    selectedApiIDs.value = [];
    permissionForm.value.parent_id = noParent;
    void ensureEditorDirectories(realm);
  },
);
watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("directory.realms.label") }}
          <SSelect v-model="filters.realm" :items="realmOptions" />
        </label>
        <label>
          {{ t("common.type") }}
          <SSelect :key="locale" v-model="filters.type" :items="filterTypes" />
        </label>
        <label>
          {{ t("directory.permissions.route") }}
          <SInput v-model="filters.route" :placeholder="t('directory.permissions.routePlaceholder')" />
        </label>
        <label>
          {{ t("common.status") }}
          <SSelect :key="`${locale}-status`" v-model="filters.enabled" :items="statusOptions" />
        </label>
        <div class="directory-filter-actions" style="--directory-action-row: 2">
          <SButton type="button" variant="outline" @click="reset">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.permissions.listTitle") }}</h2>
        <div class="flex items-center gap-3">
          <span v-if="selectedPermissionCount" class="text-sm text-muted-foreground">
            {{ t("directory.permissions.selectedCount", { count: selectedPermissionCount }) }}
          </span>
          <SButton v-if="selectedPermissionCount" size="sm" variant="outline" @click="clearPermissionSelection">
            {{ t("directory.permissions.clearSelection") }}
          </SButton>
          <SButton size="sm" @click="createPermission">{{ t("directory.permissions.create") }}</SButton>
        </div>
      </div>
      <STable
        :data="tableRows"
        :columns="columns"
        :content-props="tableContentProps"
        :row-key="(row) => row.permission.id"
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
            :disabled="currentPagePermissionIDs.length === 0"
            :control-props="{ 'aria-label': t('directory.permissions.selectPage') }"
            @update:model-value="togglePageSelection($event === true)"
          />
        </template>
        <template #selection="{ row }">
          <SCheckbox
            :model-value="permissionCheckState(directoryPermissions, row.permission.id, selectedPermissionIDSet)"
            :control-props="{ 'aria-label': t('directory.permissions.selectPermission', { name: adminPermissionTitle(row.permission.route) }) }"
            @update:model-value="togglePermissionSelection(row.permission.id, $event === true)"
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

    <SDialog
      v-model:open="editorOpen"
      :title="editingPermission ? t('directory.permissions.edit') : t('directory.permissions.create')"
      size="xl"
      :ui="{
        popup: 'flex h-[min(760px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[960px] flex-col',
        content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <STabs v-model="editorTab" :items="editorTabs" size="sm" :enable-indicator="false" :aria-label="t('directory.permissions.listTitle')" />
      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="savePermission">
        <section v-show="editorTab === 'details'" class="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto py-4 sm:grid-cols-2">
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.realms.label") }}</span>
            <SSelect v-model="permissionForm.realm" :disabled="Boolean(editingPermission)" :items="realmOptions" />
          </label>
          <label class="grid gap-2 text-sm">
            <span>{{ t("common.type") }}</span>
            <SSelect v-model="permissionForm.type" :items="types" />
          </label>
          <label v-if="permissionForm.type !== 'root_menu'" class="grid gap-2 text-sm">
            <span>{{ t("directory.permissions.parent") }}</span>
            <SSelect v-model="permissionForm.parent_id" :items="parentOptions" />
          </label>
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.permissions.route") }}</span>
            <SInput v-model="permissionForm.route" />
          </label>
          <label class="grid gap-2 text-sm sm:col-span-2">
            <span>{{ t("directory.permissions.descriptionLabel") }}</span>
            <SInput v-model="permissionForm.description" />
          </label>
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.permissions.icon") }}</span>
            <SInput v-model="permissionForm.icon" />
          </label>
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.permissions.sort") }}</span>
            <SInput
              :model-value="String(permissionForm.sort)"
              type="number"
              @update:model-value="permissionForm.sort = Number($event) || 0"
            />
          </label>
          <label class="flex min-h-10 items-center gap-3 text-sm sm:col-span-2">
            <SCheckbox v-model="permissionForm.enabled" />
            {{ t("common.enabled") }}
          </label>
        </section>
        <section v-show="editorTab === 'apis'" class="grid min-h-0 flex-1 grid-rows-[auto_auto_minmax(0,1fr)] gap-3 py-4">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.permissions.apiSearchLabel") }}</span>
              <SInput v-model="apiSearch" :placeholder="t('directory.permissions.apiSearchPlaceholder')" />
            </label>
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.permissions.apiStatusLabel") }}</span>
              <SSelect v-model="apiStatusFilter" :items="apiStatusOptions" />
            </label>
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.permissions.apiBindingFilterLabel") }}</span>
              <SSelect v-model="apiBindingFilter" :items="apiBindingOptions" />
            </label>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm text-muted-foreground">{{ t("directory.permissions.selectedApiCount", { count: selectedApiIDs.length }) }}</span>
            <div class="flex flex-wrap gap-2">
              <SButton type="button" size="sm" variant="outline" :disabled="!visibleUnselectedApiCount || editorDirectoryLoading" @click="selectVisibleApis">
                {{ t("directory.permissions.selectVisibleApis") }}
              </SButton>
              <SButton type="button" size="sm" variant="outline" :disabled="!selectedApiIDs.length" @click="clearApiSelection">
                {{ t("directory.permissions.clearApiSelection") }}
              </SButton>
            </div>
          </div>
          <div class="min-h-0 overflow-y-auto border-y" :aria-busy="editorDirectoryLoading">
            <div v-if="editorDirectoryLoading" class="py-8 text-center text-sm text-muted-foreground">{{ t("directory.permissions.loadingApis") }}</div>
            <div v-else-if="!filteredApiOptions.length" class="py-8 text-center text-sm text-muted-foreground">
              {{ t("directory.permissions.noMatchingApis") }}
            </div>
            <template v-else>
              <label
                v-for="api in filteredApiOptions"
                :key="api.id"
                class="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-2 last:border-b-0"
                :title="!api.active ? t('common.disabled') : !api.authorizationRequired ? t('common.notRequired') : undefined"
              >
                <SCheckbox
                  :model-value="api.selected"
                  :disabled="api.disabled"
                  @update:model-value="toggleApi(api.id, Boolean($event))"
                />
                <span class="min-w-0">
                  <span class="block truncate text-sm font-500">{{ api.label }}</span>
                  <code class="block truncate text-xs text-muted-foreground">{{ api.operationCode }}</code>
                </span>
                <span class="flex flex-wrap justify-end gap-1">
                  <STag :color="api.active ? 'success' : 'secondary'" variant="soft">
                    {{ api.active ? t("common.enabled") : t("common.disabled") }}
                  </STag>
                  <STag :color="api.authorizationRequired ? 'warning' : 'secondary'" variant="soft">
                    {{ api.authorizationRequired ? t("common.required") : t("common.notRequired") }}
                  </STag>
                </span>
              </label>
            </template>
          </div>
        </section>
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="editorSaving" @click="savePermission">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>

    <SDialog v-model:open="deleteOpen" :title="t('common.confirmDelete')">
      <p class="text-sm text-muted-foreground">{{ t("common.deleteConfirm", { name: deletingPermission?.route || '' }) }}</p>
      <template #footer>
        <SButton variant="outline" :disabled="deleting" @click="deleteOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton color="destructive" :loading="deleting" @click="deletePermission">{{ t("common.delete") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>
