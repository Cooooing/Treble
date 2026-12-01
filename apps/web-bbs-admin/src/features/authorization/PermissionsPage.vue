<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { useResizableTable } from "@/composables/useResizableTable";
import { adminApi } from "@/services/admin-api";
import type { Api, Permission } from "@/shared/types";
import { usePreferencesStore } from "@/stores/preferences";

const allType = "__all__";
const noParent = 0;
const { t, locale } = useI18n();
const preferences = usePreferencesStore();
const rows = ref<Permission[]>([]);
const directoryPermissions = ref<Permission[]>([]);
const directoryApis = ref<Api[]>([]);
const loading = ref(false);
const filters = ref({ keyword: "", type: allType });
const applied = ref({ ...filters.value });
const page = ref(1);
const total = ref(0);
const editorOpen = ref(false);
const editorSaving = ref(false);
const editingPermission = ref<Permission>();
const permissionForm = ref<Permission>(newPermission());
const selectedApiIDs = ref<number[]>([]);
const deleteOpen = ref(false);
const deletingPermission = ref<Permission>();
const deleting = ref(false);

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
const parentOptions = computed(() => [
  { label: t("directory.permissions.noParent"), value: noParent },
  ...directoryPermissions.value
    .filter((permission) => permission.id !== permissionForm.value.id && permission.type !== "button")
    .map((permission) => ({ label: `${permission.name} (${typeLabel.value[permission.type]})`, value: permission.id })),
]);
const apiOptions = computed(() =>
  directoryApis.value.map((api) => ({
    id: api.id,
    label: api.name || api.operation_code,
    disabled: !api.active,
  })),
);
const pageSize = computed(() => preferences.settings.pageSize);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const columns = computed<TableColumn<Permission>[]>(() => [
  {
    accessorKey: "name",
    header: t("directory.permissions.name"),
    size: 220,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => h("span", { class: "font-600" }, row.original.name),
  },
  {
    accessorKey: "code",
    header: t("directory.permissions.code"),
    size: 240,
    minSize: 180,
    resizable: true,
  },
  {
    accessorKey: "type",
    header: t("common.type"),
    size: 150,
    minSize: 125,
    resizable: true,
    cell: ({ row }) => typeLabel.value[row.original.type],
  },
  {
    accessorKey: "route",
    header: t("directory.permissions.route"),
    size: 300,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => row.original.route || "-",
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
    size: 156,
    minSize: 156,
    fixed: "end",
    resizable: false,
    cell: ({ row }) =>
      h("div", { class: "flex items-center justify-end gap-2" }, [
        h(SButton, { size: "sm", variant: "outline", onClick: () => editPermission(row.original) }, () => t("common.edit")),
        h(
          SButton,
          { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmDelete(row.original) },
          () => t("common.delete"),
        ),
      ]),
  },
]);
const { columnSizing, contentProps, setTableElement } = useResizableTable(columns);

function newPermission(): Permission {
  return {
    id: 0,
    code: "",
    name: "",
    type: "menu",
    parent_id: noParent,
    route: "",
    icon: "",
    sort: 0,
    enabled: true,
    api_ids: [],
  };
}

async function refreshDirectories() {
  const [permissions, apis] = await Promise.all([
    adminApi.permissions({ page: 1, size: 1000 }),
    adminApi.apis({ page: 1, size: 1000 }),
  ]);
  directoryPermissions.value = permissions.rows;
  directoryApis.value = apis.rows;
}

async function load() {
  loading.value = true;
  try {
    const directoryRequest = directoryPermissions.value.length && directoryApis.value.length ? undefined : refreshDirectories();
    const result = await adminApi.permissions({
      keyword: applied.value.keyword,
      page: page.value,
      size: pageSize.value,
      type: applied.value.type === allType ? undefined : (applied.value.type as Permission["type"]),
    });
    await directoryRequest;
    rows.value = result.rows;
    total.value = result.page.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "加载权限目录失败。");
  } finally {
    loading.value = false;
  }
}

function search() {
  applied.value = { ...filters.value };
  if (page.value === 1) void load();
  else page.value = 1;
}

function reset() {
  filters.value = { keyword: "", type: allType };
  search();
}

function createPermission() {
  editingPermission.value = undefined;
  permissionForm.value = newPermission();
  selectedApiIDs.value = [];
  editorOpen.value = true;
}

function editPermission(permission: Permission) {
  editingPermission.value = permission;
  permissionForm.value = { ...permission, parent_id: permission.parent_id || noParent };
  selectedApiIDs.value = [...(permission.api_ids || [])];
  editorOpen.value = true;
}

function toggleApi(apiID: number, checked: boolean) {
  selectedApiIDs.value = checked ? [...selectedApiIDs.value, apiID] : selectedApiIDs.value.filter((id) => id !== apiID);
}

async function savePermission() {
  const code = permissionForm.value.code.trim();
  const name = permissionForm.value.name.trim();
  if (!code || !name) {
    toast.error("请输入权限名称和编码。");
    return;
  }

  editorSaving.value = true;
  try {
    const parentID = permissionForm.value.type === "root_menu" ? undefined : permissionForm.value.parent_id || undefined;
    await adminApi.upsertPermission({
      ...permissionForm.value,
      code,
      name,
      parent_id: parentID,
      route: permissionForm.value.route?.trim(),
      icon: permissionForm.value.icon?.trim(),
      sort: Number(permissionForm.value.sort) || 0,
      api_ids: selectedApiIDs.value,
    });
    editorOpen.value = false;
    toast.success(t("directory.permissions.saveSuccess"));
    await refreshDirectories();
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "保存权限失败。");
  } finally {
    editorSaving.value = false;
  }
}

function confirmDelete(permission: Permission) {
  deletingPermission.value = permission;
  deleteOpen.value = true;
}

async function deletePermission() {
  if (!deletingPermission.value) return;

  deleting.value = true;
  try {
    await adminApi.deletePermission(deletingPermission.value.id);
    deleteOpen.value = false;
    toast.success(t("directory.permissions.deleteSuccess"));
    await refreshDirectories();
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
watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("common.keyword") }}
          <SInput v-model="filters.keyword" :placeholder="t('directory.permissions.keywordPlaceholder')" />
        </label>
        <label>
          {{ t("common.type") }}
          <SSelect :key="locale" v-model="filters.type" :items="filterTypes" />
        </label>
        <div class="directory-filter-actions">
          <SButton type="button" variant="outline" @click="reset">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.permissions.listTitle") }}</h2>
        <SButton size="sm" @click="createPermission">{{ t("directory.permissions.create") }}</SButton>
      </div>
      <STable
        :ref="setTableElement"
        v-model:column-sizing="columnSizing"
        :content-props="contentProps"
        :data="rows"
        :columns="columns"
        :row-key="(row) => row.id"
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

    <SDialog
      v-model:open="editorOpen"
      :title="editingPermission ? t('directory.permissions.edit') : t('directory.permissions.create')"
      class="permission-editor-dialog"
      size="lg"
      :ui="{
        popup: 'flex max-h-[calc(100dvh-2rem)] flex-col',
        content: 'min-h-0 overflow-y-auto',
        footer: 'shrink-0',
      }"
    >
      <form class="grid gap-4" @submit.prevent="savePermission">
        <label class="grid gap-2 text-sm">
          <span>{{ t("directory.permissions.code") }}</span>
          <SInput v-model="permissionForm.code" :disabled="Boolean(editingPermission)" />
        </label>
        <label class="grid gap-2 text-sm">
          <span>{{ t("directory.permissions.name") }}</span>
          <SInput v-model="permissionForm.name" />
        </label>
        <div class="grid gap-2 text-sm">
          <span>{{ t("common.type") }}</span>
          <SSelect v-model="permissionForm.type" :items="types" />
        </div>
        <div v-if="permissionForm.type !== 'root_menu'" class="grid gap-2 text-sm">
          <span>{{ t("directory.permissions.parent") }}</span>
          <SSelect v-model="permissionForm.parent_id" :items="parentOptions" />
        </div>
        <label class="grid gap-2 text-sm">
          <span>{{ t("directory.permissions.route") }}</span>
          <SInput v-model="permissionForm.route" />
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
        <label class="flex min-h-10 items-center gap-3 text-sm">
          <SCheckbox v-model="permissionForm.enabled" />
          {{ t("common.enabled") }}
        </label>
        <div class="grid gap-2 text-sm">
          <span>{{ t("directory.permissions.apiBinding") }}</span>
          <div class="max-h-56 overflow-auto rounded-md border p-2">
            <label v-for="api in apiOptions" :key="api.id" class="flex min-h-10 items-center gap-3 rounded px-2 hover:bg-muted">
              <SCheckbox
                :model-value="selectedApiIDs.includes(api.id)"
                :disabled="api.disabled"
                @update:model-value="toggleApi(api.id, Boolean($event))"
              />
              {{ api.label }}
            </label>
          </div>
        </div>
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="editorSaving" @click="savePermission">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>

    <SDialog v-model:open="deleteOpen" :title="t('common.confirmDelete')">
      <p class="text-sm text-muted-foreground">{{ t("common.deleteConfirm", { name: deletingPermission?.name || '' }) }}</p>
      <template #footer>
        <SButton variant="outline" :disabled="deleting" @click="deleteOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton color="destructive" :loading="deleting" @click="deletePermission">{{ t("common.delete") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>
