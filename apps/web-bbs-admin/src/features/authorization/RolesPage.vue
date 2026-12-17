<script setup lang="ts">
import { computed, h, onDeactivated, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STabs, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { adminPermissionTitle } from "@/router/admin-pages";
import { adminSdk } from "@/services/admin-sdk";
import { mapPermission, mapRole } from "@/shared/admin-models";
import { LOGIN_REALM, type LoginRealm, type Permission, type Role } from "@/shared/types";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";
import {
  flattenPermissionTree,
  permissionCheckState,
  permissionTreeMatches,
  togglePermissionSubtree,
} from "./permission-tree";

defineOptions({ name: "RolesPage" });

type RoleForm = Pick<Role, "id" | "realm" | "name" | "description" | "enabled">;

const { t, locale } = useI18n();
const tableContentProps = { style: { width: "max-content", minWidth: "100%" } };
const preferences = usePreferencesStore();
const auth = useAuthStore();
const rows = ref<Role[]>([]);
const permissions = ref<Permission[]>([]);
const collapsedPermissionIDs = ref(new Set<number>());
const loading = ref(false);
const listRequest = createLatestRequest();
const allStatus = "__all__";
const filters = ref({ realm: LOGIN_REALM.BBS_ADMIN as LoginRealm, name: "", enabled: allStatus });
const applied = ref({ ...filters.value });
const permissionRealm = ref<LoginRealm>();
const page = ref(1);
const total = ref(0);
const selectedRoleIDs = ref<number[]>([]);
const selected = ref<number[]>([]);
const editorOpen = ref(false);
const editorSaving = ref(false);
const editingRole = ref<Role>();
const roleForm = ref<RoleForm>(newRoleForm());
const editorTab = ref<"details" | "permissions">("details");
const originalPermissionIDs = ref<number[]>([]);
const permissionSearch = ref("");
const permissionStatusFilter = ref<"all" | "enabled" | "disabled">("all");
const permissionBindingFilter = ref<"all" | "selected" | "unselected">("all");
const deleteOpen = ref(false);
const deletingRole = ref<Role>();
const deleting = ref(false);
onDeactivated(() => {
  listRequest.invalidate();
  loading.value = false;
  editorOpen.value = false;
  deleteOpen.value = false;
});

const pageSize = computed(() => preferences.settings.pageSize);
const rootRoleName = computed(() => auth.businessConfiguration?.authorization.root_role_name);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const selectableRoles = computed(() => rows.value.filter((role) => !isRootRole(role)));
const selectedRoleIDSet = computed(() => new Set(selectedRoleIDs.value));
const pageSelectionState = computed<boolean | "indeterminate">(() => {
  const selectedCount = selectableRoles.value.filter((role) => selectedRoleIDSet.value.has(role.id)).length;
  if (selectedCount === 0) return false;
  return selectedCount === selectableRoles.value.length ? true : "indeterminate";
});
const selectedRoleCount = computed(() => selectedRoleIDs.value.length);
const realmOptions = computed(() => [
  { label: t("directory.realms.bbs"), value: LOGIN_REALM.BBS },
  { label: t("directory.realms.bbsAdmin"), value: LOGIN_REALM.BBS_ADMIN },
]);
const statusOptions = computed(() => [
  { label: t("common.allStatus"), value: allStatus },
  { label: t("common.enabled"), value: "true" },
  { label: t("common.disabled"), value: "false" },
]);
const permissionOptions = computed(() => {
  const query = permissionSearch.value.trim().toLocaleLowerCase();
  const selectedPermissionIDs = new Set(selected.value);
  const hasFilters =
    Boolean(query) || permissionStatusFilter.value !== "all" || permissionBindingFilter.value !== "all";
  const matches = (permission: Permission) => {
    const isSelected = permissionCheckState(permissions.value, permission.id, selectedPermissionIDs) !== false;
    const matchesSearch = !query || `${adminPermissionTitle(permission.route)} ${permission.route}`.toLocaleLowerCase().includes(query);
    const matchesStatus =
      permissionStatusFilter.value === "all" ||
      (permissionStatusFilter.value === "enabled" ? permission.enabled : !permission.enabled);
    const matchesBinding =
      permissionBindingFilter.value === "all" ||
      (permissionBindingFilter.value === "selected" ? isSelected : !isSelected);
    return matchesSearch && matchesStatus && matchesBinding;
  };
  const treeRows = hasFilters
    ? permissionTreeMatches(permissions.value, matches, collapsedPermissionIDs.value)
    : flattenPermissionTree(permissions.value, collapsedPermissionIDs.value);
  return treeRows.map(({ permission, depth, hasChildren, expanded }) => ({
    ...permission,
    name: adminPermissionTitle(permission.route),
    depth,
    hasChildren,
    expanded,
    matches: matches(permission),
    selected: permissionCheckState(permissions.value, permission.id, selectedPermissionIDs),
    value: permission.id,
    disabled: !permission.enabled && permissionCheckState(permissions.value, permission.id, selectedPermissionIDs) === false,
  }));
});
const permissionTypeLabels = computed(() => ({
  root_menu: t("directory.permissions.rootMenu"),
  menu: t("directory.permissions.menu"),
  button: t("directory.permissions.button"),
}));
const permissionStatusOptions = computed(() => [
  { label: t("directory.bindings.allStatuses"), value: "all" },
  { label: t("common.enabled"), value: "enabled" },
  { label: t("common.disabled"), value: "disabled" },
]);
const permissionBindingOptions = computed(() => [
  { label: t("directory.bindings.allBindings"), value: "all" },
  { label: t("directory.bindings.selectedOnly"), value: "selected" },
  { label: t("directory.bindings.unselectedOnly"), value: "unselected" },
]);
const visibleSelectablePermissionIDs = computed(() =>
  permissionOptions.value.filter((permission) => permission.matches && permission.enabled).map((permission) => permission.id),
);
const visibleUnselectedPermissionCount = computed(
  () => visibleSelectablePermissionIDs.value.filter((id) => !selected.value.includes(id)).length,
);
const editorTabs = computed(() => [
  { value: "details", label: t("directory.roles.detailsTab") },
  { value: "permissions", label: `${t("directory.roles.permissionsTab")} (${selected.value.length})` },
]);
const columns = computed<TableColumn<Role>[]>(() => [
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
    accessorKey: "realm",
    header: t("directory.realms.label"),
    size: 180,
    minSize: 150,
    resizable: true,
    cell: ({ row }) => directoryTableText(t(row.original.realm === LOGIN_REALM.BBS ? "directory.realms.bbs" : "directory.realms.bbsAdmin")),
  },
  {
    accessorKey: "name",
    header: t("directory.roles.name"),
    size: 260,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.name, "font-600"),
  },
  {
    accessorKey: "description",
    header: t("directory.roles.descriptionLabel"),
    minSize: 220,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.description),
  },
  {
    accessorKey: "enabled",
    header: t("common.status"),
    size: 140,
    minSize: 120,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        { color: row.original.enabled ? "success" : "destructive", variant: "soft" },
        () => (row.original.enabled ? t("common.enabled") : t("common.disabled")),
      ),
  },
  {
    id: "actions",
    accessorFn: (row) => row.id,
    header: t("common.actions"),
    size: 144,
    minSize: 144,
    fixed: "end",
    resizable: true,
    cell: ({ row }) =>
      isRootRole(row.original)
        ? undefined
        : h("div", { class: "flex items-center justify-start gap-2" }, [
            h(SButton, { size: "sm", variant: "outline", onClick: () => editRole(row.original) }, () => t("common.edit")),
            h(
              SButton,
              { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmDelete(row.original) },
              () => t("common.delete"),
            ),
          ]),
  },
]);

function newRoleForm(): RoleForm {
  return { id: 0, realm: applied.value.realm, name: "", description: "", enabled: true };
}

function isRootRole(role: Role) {
  return role.name === rootRoleName.value;
}

async function load() {
  const requestID = listRequest.begin();
  loading.value = true;
  try {
    const [rolePage, permissionTreePage] = await Promise.all([
      adminSdk.roles.pageRoles({
        pageRolesReq: {
          page: { page: String(page.value), size: String(pageSize.value) },
          realm: applied.value.realm,
          name: applied.value.name.trim() || undefined,
          enabled: applied.value.enabled === allStatus ? undefined : applied.value.enabled === "true",
        },
      }),
      permissionRealm.value === applied.value.realm
        ? Promise.resolve(undefined)
        : (async () => {
            const size = 1000;
            const firstPage = await adminSdk.permissions.pagePermissions({
              pagePermissionsReq: { page: { page: "1", size: String(size) }, realm: applied.value.realm },
            });
            const permissionsPageCount = Math.ceil(Number(firstPage.page?.total ?? 0) / size);
            const remaining = await Promise.all(Array.from({ length: permissionsPageCount - 1 }, (_, index) =>
              adminSdk.permissions.pagePermissions({
                pagePermissionsReq: { page: { page: String(index + 2), size: String(size) }, realm: applied.value.realm },
              }),
            ));
            return [...(firstPage.rows ?? []), ...remaining.flatMap((result) => result.rows ?? [])].map(mapPermission);
          })(),
    ]);
    if (listRequest.isCurrent(requestID)) {
      rows.value = (rolePage.rows ?? []).map(mapRole);
      total.value = Number(rolePage.page?.total ?? 0);
      if (permissionTreePage) {
        permissions.value = permissionTreePage;
        permissionRealm.value = applied.value.realm;
      }
    }
  } catch (error) {
    if (listRequest.isCurrent(requestID)) toast.error(error instanceof Error ? error.message : "加载角色目录失败。");
  } finally {
    if (listRequest.isCurrent(requestID)) loading.value = false;
  }
}

function search() {
  selectedRoleIDs.value = [];
  applied.value = { ...filters.value };
  if (page.value === 1) void load();
  else page.value = 1;
}

function reset() {
  filters.value = { realm: LOGIN_REALM.BBS_ADMIN, name: "", enabled: allStatus };
  search();
}

function createRole() {
  editingRole.value = undefined;
  roleForm.value = newRoleForm();
  selected.value = [];
  originalPermissionIDs.value = [];
  editorTab.value = "details";
  editorOpen.value = true;
}

function editRole(role: Role) {
  editingRole.value = role;
  roleForm.value = { id: role.id, realm: role.realm, name: role.name, description: role.description, enabled: role.enabled };
  selected.value = [...(role.permission_ids || [])];
  originalPermissionIDs.value = [...selected.value];
  editorTab.value = "details";
  editorOpen.value = true;
}

async function saveRole() {
  const name = roleForm.value.name.trim();
  if (!name) {
    editorTab.value = "details";
    toast.error("请输入角色名称。");
    return;
  }

  editorSaving.value = true;
  try {
    const saved = await adminSdk.roles.upsertRole({
      upsertRoleReq: {
        id: String(roleForm.value.id),
        realm: roleForm.value.realm,
        name,
        description: roleForm.value.description.trim(),
        enabled: roleForm.value.enabled,
      },
    });
    const savedRole = mapRole(saved.row ?? {});
    const original = new Set(originalPermissionIDs.value);
    const permissionsChanged =
      selected.value.length !== original.size || selected.value.some((permissionID) => !original.has(permissionID));
    if (permissionsChanged) {
      try {
        await adminSdk.roles.setRolePermissions({
          setRolePermissionsReq: {
            roleId: String(savedRole.id),
            realm: savedRole.realm,
            permissionIds: selected.value.map(String),
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        toast.error(`${t("directory.roles.detailsSavedPermissionFailed")}${message ? ` ${message}` : ""}`);
        return;
      }
    }
    editorOpen.value = false;
    toast.success(t("directory.roles.saveSuccess"));
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "保存角色失败。");
  } finally {
    editorSaving.value = false;
  }
}

function confirmDelete(role: Role) {
  deletingRole.value = role;
  deleteOpen.value = true;
}

async function deleteRole() {
  if (!deletingRole.value) return;

  deleting.value = true;
  try {
    await adminSdk.roles.deleteRole({
      deleteRoleReq: { id: String(deletingRole.value.id), realm: deletingRole.value.realm },
    });
    deleteOpen.value = false;
    clearRoleSelection();
    toast.success(t("directory.roles.deleteSuccess"));
    if (rows.value.length === 1 && page.value > 1) page.value -= 1;
    else await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "删除角色失败。");
  } finally {
    deleting.value = false;
  }
}

function togglePermission(permissionID: number, checked: boolean) {
  selected.value = togglePermissionSubtree(
    permissions.value,
    selected.value,
    permissionID,
    checked,
    (permission) => permission.enabled,
  );
}

function toggleRoleSelection(role: Role, checked: boolean) {
  if (isRootRole(role)) return;
  const next = new Set(selectedRoleIDs.value);
  if (checked) next.add(role.id);
  else next.delete(role.id);
  selectedRoleIDs.value = [...next];
}

function togglePageSelection(checked: boolean) {
  const next = new Set(selectedRoleIDs.value);
  for (const role of selectableRoles.value) {
    if (checked) next.add(role.id);
    else next.delete(role.id);
  }
  selectedRoleIDs.value = [...next];
}

function clearRoleSelection() {
  selectedRoleIDs.value = [];
}

function selectVisiblePermissions() {
  selected.value = [...new Set([...selected.value, ...visibleSelectablePermissionIDs.value])];
}

function clearPermissionSelection() {
  selected.value = [];
}

function togglePermissionTree(permissionID: number) {
  const collapsed = new Set(collapsedPermissionIDs.value);
  if (collapsed.has(permissionID)) collapsed.delete(permissionID);
  else collapsed.add(permissionID);
  collapsedPermissionIDs.value = collapsed;
}

function resetPermissionBrowser() {
  permissionSearch.value = "";
  permissionStatusFilter.value = "all";
  permissionBindingFilter.value = "all";
}

watch([page, pageSize], () => void load(), { immediate: true });
watch(editorOpen, (open) => {
  if (open) resetPermissionBrowser();
});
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
          {{ t("directory.roles.name") }}
          <SInput v-model="filters.name" :placeholder="t('directory.roles.name')" />
        </label>
        <label>
          {{ t("common.status") }}
          <SSelect :key="locale" v-model="filters.enabled" :items="statusOptions" />
        </label>
        <div class="directory-filter-actions">
          <SButton type="button" variant="outline" @click="reset">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.roles.listTitle") }}</h2>
        <div class="flex items-center gap-3">
          <span v-if="selectedRoleCount" class="text-sm text-muted-foreground">
            {{ t("directory.roles.selectedCount", { count: selectedRoleCount }) }}
          </span>
          <SButton v-if="selectedRoleCount" size="sm" variant="outline" @click="clearRoleSelection">
            {{ t("common.clearSelection") }}
          </SButton>
          <SButton size="sm" @click="createRole">{{ t("directory.roles.create") }}</SButton>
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
            :disabled="selectableRoles.length === 0"
            :control-props="{ 'aria-label': t('directory.roles.selectPage') }"
            @update:model-value="togglePageSelection($event === true)"
          />
        </template>
        <template #selection="{ row }">
          <SCheckbox
            :model-value="selectedRoleIDSet.has(row.id)"
            :disabled="isRootRole(row)"
            :control-props="{ 'aria-label': t('directory.roles.selectRole', { name: row.name }) }"
            @update:model-value="toggleRoleSelection(row, $event === true)"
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
      :title="editingRole ? t('directory.roles.edit') : t('directory.roles.create')"
      size="xl"
      :ui="{
        popup: 'flex h-[min(760px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[960px] flex-col',
        content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <STabs v-model="editorTab" :items="editorTabs" size="sm" :enable-indicator="false" :aria-label="t('directory.roles.listTitle')" />
      <form class="flex min-h-0 flex-1 flex-col overflow-hidden" @submit.prevent="saveRole">
        <section v-show="editorTab === 'details'" class="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto py-4">
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.roles.name") }}</span>
            <SInput v-model="roleForm.name" :disabled="Boolean(editingRole)" />
          </label>
          <label class="grid gap-2 text-sm">
            <span>{{ t("directory.roles.descriptionLabel") }}</span>
            <SInput v-model="roleForm.description" />
          </label>
          <label class="flex min-h-10 items-center gap-3 text-sm">
            <SCheckbox v-model="roleForm.enabled" />
            {{ t("common.enabled") }}
          </label>
        </section>
        <section v-show="editorTab === 'permissions'" class="grid min-h-0 flex-1 grid-rows-[auto_auto_minmax(0,1fr)] gap-3 py-4">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.bindings.searchPermissions") }}</span>
              <SInput v-model="permissionSearch" :placeholder="t('directory.bindings.searchPermissionsPlaceholder')" />
            </label>
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.bindings.resourceStatus") }}</span>
              <SSelect :key="`${locale}-permission-status`" v-model="permissionStatusFilter" :items="permissionStatusOptions" />
            </label>
            <label class="grid gap-1 text-sm">
              <span>{{ t("directory.bindings.bindingStatus") }}</span>
              <SSelect :key="`${locale}-permission-binding`" v-model="permissionBindingFilter" :items="permissionBindingOptions" />
            </label>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm text-muted-foreground">
              {{ t("directory.bindings.selectedCount", { count: selected.length }) }}
            </span>
            <div class="flex flex-wrap gap-2">
              <SButton
                type="button"
                size="sm"
                variant="outline"
                :disabled="!visibleUnselectedPermissionCount"
                @click="selectVisiblePermissions"
              >
                {{ t("directory.bindings.selectVisible") }}
              </SButton>
              <SButton type="button" size="sm" variant="outline" :disabled="!selected.length" @click="clearPermissionSelection">
                {{ t("directory.bindings.clearSelection") }}
              </SButton>
            </div>
          </div>
          <div class="min-h-0 overflow-y-auto border-y">
            <p v-if="!permissionOptions.length" class="py-8 text-center text-sm text-muted-foreground">
              {{ permissions.length ? t("directory.bindings.noMatchingPermissions") : t("directory.roles.noPermissions") }}
            </p>
            <template v-else>
              <div
                v-for="option in permissionOptions"
                :key="option.id"
                class="grid min-h-14 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-2 last:border-b-0"
              >
                <SButton
                  v-if="option.hasChildren"
                  type="button"
                  size="sm"
                  variant="ghost"
                  class="h-7 w-7 p-0"
                  :aria-label="option.expanded ? t('common.collapse') : t('common.expand')"
                  @click="togglePermissionTree(option.id)"
                >
                  <Icon :icon="option.expanded ? 'lucide:chevron-down' : 'lucide:chevron-right'" />
                </SButton>
                <span v-else class="inline-block h-7 w-7" />
                <SCheckbox
                  :model-value="option.selected"
                  :disabled="option.disabled"
                  @update:model-value="togglePermission(option.value, $event === true)"
                />
                <span class="min-w-0" :style="{ paddingInlineStart: `${option.depth * 20}px` }">
                  <span class="block truncate text-sm font-500">{{ option.name }}</span>
                  <code class="block truncate text-xs text-muted-foreground">{{ option.route }}</code>
                </span>
                <span class="flex flex-wrap justify-end gap-1">
                  <STag :color="option.enabled ? 'success' : 'secondary'" variant="soft">
                    {{ option.enabled ? t("common.enabled") : t("common.disabled") }}
                  </STag>
                  <STag color="secondary" variant="soft">{{ permissionTypeLabels[option.type] }}</STag>
                </span>
              </div>
            </template>
          </div>
        </section>
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="editorSaving" @click="saveRole">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>

    <SDialog v-model:open="deleteOpen" :title="t('common.confirmDelete')">
      <p class="text-sm text-muted-foreground">{{ t("common.deleteConfirm", { name: deletingRole?.name || '' }) }}</p>
      <template #footer>
        <SButton variant="outline" :disabled="deleting" @click="deleteOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton color="destructive" :loading="deleting" @click="deleteRole">{{ t("common.delete") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>
