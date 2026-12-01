<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { useResizableTable } from "@/composables/useResizableTable";
import { adminApi } from "@/services/admin-api";
import type { Permission, Role } from "@/shared/types";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

type RoleForm = Pick<Role, "id" | "name" | "description" | "enabled">;

const { t } = useI18n();
const preferences = usePreferencesStore();
const auth = useAuthStore();
const rows = ref<Role[]>([]);
const permissions = ref<Permission[]>([]);
const loading = ref(false);
const keyword = ref("");
const applied = ref("");
const page = ref(1);
const total = ref(0);
const selected = ref<number[]>([]);
const binding = ref<Role>();
const bindingOpen = ref(false);
const bindingSaving = ref(false);
const editorOpen = ref(false);
const editorSaving = ref(false);
const editingRole = ref<Role>();
const roleForm = ref<RoleForm>(newRoleForm());
const deleteOpen = ref(false);
const deletingRole = ref<Role>();
const deleting = ref(false);

const pageSize = computed(() => preferences.settings.pageSize);
const rootRoleName = computed(() => auth.businessConfiguration?.authorization.root_role_name);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const permissionOptions = computed(() =>
  permissions.value.map((permission) => ({
    label: `${permission.name} (${permission.code})`,
    value: permission.id,
    disabled: !permission.enabled,
  })),
);
const columns = computed<TableColumn<Role>[]>(() => [
  {
    accessorKey: "name",
    header: t("directory.roles.name"),
    size: 260,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => h("span", { class: "font-600" }, row.original.name),
  },
  {
    accessorKey: "description",
    header: t("directory.roles.descriptionLabel"),
    size: 480,
    minSize: 220,
    resizable: true,
    cell: ({ row }) => row.original.description || "-",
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
    size: 248,
    minSize: 248,
    fixed: "end",
    resizable: false,
    cell: ({ row }) =>
      isRootRole(row.original)
        ? undefined
        : h("div", { class: "flex items-center justify-end gap-2" }, [
            h(SButton, { size: "sm", variant: "outline", onClick: () => editRole(row.original) }, () => t("common.edit")),
            h(
              SButton,
              { size: "sm", variant: "outline", color: "destructive", onClick: () => confirmDelete(row.original) },
              () => t("common.delete"),
            ),
            h(SButton, { size: "sm", variant: "outline", onClick: () => bind(row.original) }, () =>
              t("directory.roles.bindPermission"),
            ),
          ]),
  },
]);
const { columnSizing, contentProps, setTableElement } = useResizableTable(columns);

function newRoleForm(): RoleForm {
  return { id: 0, name: "", description: "", enabled: true };
}

function isRootRole(role: Role) {
  return role.name === rootRoleName.value;
}

async function load() {
  loading.value = true;
  try {
    const [rolePage, permissionPage] = await Promise.all([
      adminApi.roles({ keyword: applied.value, page: page.value, size: pageSize.value }),
      permissions.value.length ? Promise.resolve(undefined) : adminApi.permissions({ page: 1, size: 1000 }),
    ]);
    rows.value = rolePage.rows;
    total.value = rolePage.page.total;
    if (permissionPage) permissions.value = permissionPage.rows;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "加载角色目录失败。");
  } finally {
    loading.value = false;
  }
}

function search() {
  applied.value = keyword.value;
  if (page.value === 1) void load();
  else page.value = 1;
}

function reset() {
  keyword.value = "";
  search();
}

function createRole() {
  editingRole.value = undefined;
  roleForm.value = newRoleForm();
  editorOpen.value = true;
}

function editRole(role: Role) {
  editingRole.value = role;
  roleForm.value = { id: role.id, name: role.name, description: role.description, enabled: role.enabled };
  editorOpen.value = true;
}

async function saveRole() {
  const name = roleForm.value.name.trim();
  if (!name) {
    toast.error("请输入角色名称。");
    return;
  }

  editorSaving.value = true;
  try {
    await adminApi.upsertRole({ ...roleForm.value, name, description: roleForm.value.description.trim() });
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
    await adminApi.deleteRole(deletingRole.value.id);
    deleteOpen.value = false;
    toast.success(t("directory.roles.deleteSuccess"));
    if (rows.value.length === 1 && page.value > 1) page.value -= 1;
    else await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "删除角色失败。");
  } finally {
    deleting.value = false;
  }
}

function bind(role: Role) {
  binding.value = role;
  selected.value = role.permission_ids || [];
  bindingOpen.value = true;
}

function togglePermission(permissionID: number, checked: boolean) {
  selected.value = checked ? [...selected.value, permissionID] : selected.value.filter((id) => id !== permissionID);
}

async function savePermissions() {
  if (!binding.value) return;

  bindingSaving.value = true;
  try {
    await adminApi.setRolePermissions(binding.value.id, selected.value);
    binding.value.permission_ids = [...selected.value];
    bindingOpen.value = false;
    toast.success("角色权限已保存。");
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "保存失败。");
  } finally {
    bindingSaving.value = false;
  }
}

watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("common.keyword") }}
          <SInput v-model="keyword" :placeholder="t('directory.roles.keywordPlaceholder')" />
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
        <SButton size="sm" @click="createRole">{{ t("directory.roles.create") }}</SButton>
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

    <SDialog v-model:open="editorOpen" :title="editingRole ? t('directory.roles.edit') : t('directory.roles.create')">
      <form class="grid gap-4" @submit.prevent="saveRole">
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
      </form>
      <template #footer>
        <SButton variant="outline" :disabled="editorSaving" @click="editorOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="editorSaving" @click="saveRole">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>

    <SDialog v-model:open="bindingOpen" :title="`${t('directory.roles.bindPermission')}：${binding?.name || ''}`">
      <p class="mb-4 text-sm text-muted-foreground">选择该角色拥有的菜单和按钮权限。</p>
      <div class="max-h-80 overflow-auto rounded-md border p-2">
        <label v-for="option in permissionOptions" :key="option.value" class="flex min-h-10 items-center gap-3 rounded px-2 hover:bg-muted">
          <SCheckbox
            :model-value="selected.includes(option.value)"
            :disabled="option.disabled"
            @update:model-value="togglePermission(option.value, Boolean($event))"
          />
          {{ option.label }}
        </label>
      </div>
      <template #footer>
        <SButton variant="outline" :disabled="bindingSaving" @click="bindingOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="bindingSaving" @click="savePermissions">{{ t("common.save") }}</SButton>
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
