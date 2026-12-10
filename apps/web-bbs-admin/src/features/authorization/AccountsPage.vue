<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { directoryTableText } from "@/components/directory-table-text";
import { useResizableTable } from "@/composables/useResizableTable";
import { adminApi } from "@/services/admin-api";
import { LOGIN_REALM, type Account, type Role } from "@/shared/types";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

defineOptions({ name: "AccountsPage" });

const allStatus = "__all__";
const { t, locale } = useI18n();
const rows = ref<Account[]>([]);
const roles = ref<Role[]>([]);
const loading = ref(false);
const page = ref(1);
const total = ref(0);
const filters = ref({ name: "", nickname: "", email: "", phone: "", status: allStatus });
const applied = ref({ ...filters.value });
const binding = ref<Account>();
const selected = ref<number[]>([]);
const roleSearch = ref("");
const roleStatusFilter = ref<"all" | "enabled" | "disabled">("all");
const roleBindingFilter = ref<"all" | "selected" | "unselected">("all");
const bindingOpen = ref(false);
const bindingLoading = ref(false);
const saving = ref(false);
const preferences = usePreferencesStore();
const auth = useAuthStore();
const pageSize = computed(() => preferences.settings.pageSize);
const rootAccountName = computed(() => auth.businessConfiguration?.authorization.root_account_name);
const rootRoleName = computed(() => auth.businessConfiguration?.authorization.root_role_name);

const statuses = computed(() => [
  { label: t("common.allStatus"), value: allStatus },
  { label: t("directory.accounts.normal"), value: "ACCOUNT_STATUS_NORMAL" },
  { label: t("directory.accounts.banned"), value: "ACCOUNT_STATUS_BANNED" },
  { label: t("directory.accounts.cancelled"), value: "ACCOUNT_STATUS_CANCELLED" },
]);
const options = computed(() =>
  roles.value.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    enabled: role.enabled,
    protected: role.realm === LOGIN_REALM.BBS_ADMIN && role.name === rootRoleName.value,
    selected: selected.value.includes(role.id),
    value: role.id,
    disabled: !role.enabled && !selected.value.includes(role.id),
  })),
);
const roleStatusOptions = computed(() => [
  { label: t("directory.bindings.allStatuses"), value: "all" },
  { label: t("common.enabled"), value: "enabled" },
  { label: t("common.disabled"), value: "disabled" },
]);
const roleBindingOptions = computed(() => [
  { label: t("directory.bindings.allBindings"), value: "all" },
  { label: t("directory.bindings.selectedOnly"), value: "selected" },
  { label: t("directory.bindings.unselectedOnly"), value: "unselected" },
]);
const filteredRoleOptions = computed(() => {
  const query = roleSearch.value.trim().toLocaleLowerCase();
  return options.value.filter((role) => {
    const matchesSearch = !query || `${role.name} ${role.description}`.toLocaleLowerCase().includes(query);
    const matchesStatus = roleStatusFilter.value === "all" || (roleStatusFilter.value === "enabled" ? role.enabled : !role.enabled);
    const matchesBinding = roleBindingFilter.value === "all" || (roleBindingFilter.value === "selected" ? role.selected : !role.selected);
    return matchesSearch && matchesStatus && matchesBinding;
  });
});
const visibleSelectableRoleIDs = computed(() =>
  filteredRoleOptions.value.filter((role) => role.enabled).map((role) => role.id),
);
const visibleUnselectedRoleCount = computed(
  () => visibleSelectableRoleIDs.value.filter((id) => !selected.value.includes(id)).length,
);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const columns = computed<TableColumn<Account>[]>(() => [
  {
    accessorKey: "id",
    header: t("directory.accounts.id"),
    size: 100,
    minSize: 80,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.id),
  },
  {
    accessorKey: "name",
    header: t("directory.accounts.username"),
    size: 240,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.name, "font-600"),
  },
  {
    accessorKey: "nickname",
    header: t("directory.accounts.nickname"),
    size: 210,
    minSize: 140,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.nickname),
  },
  {
    accessorKey: "email",
    header: t("directory.accounts.email"),
    size: 240,
    minSize: 170,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.email),
  },
  {
    accessorKey: "phone",
    header: t("directory.accounts.phone"),
    size: 180,
    minSize: 140,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.phone),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
    size: 160,
    minSize: 130,
    resizable: true,
    cell: ({ row }) =>
      h(
        STag,
        { color: row.original.status === "ACCOUNT_STATUS_NORMAL" ? "success" : "destructive", variant: "soft" },
        () => statusLabel(row.original.status),
      ),
  },
  {
    accessorKey: "created_at",
    header: t("directory.accounts.createdAt"),
    size: 240,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => directoryTableText(row.original.created_at ? new Date(row.original.created_at).toLocaleString() : "-"),
  },
  {
    id: "actions",
    accessorFn: (row) => row.id,
    header: t("common.actions"),
    size: 152,
    minSize: 152,
    fixed: "end",
    resizable: false,
    cell: ({ row }) =>
      row.original.name === rootAccountName.value
        ? undefined
        : h("div", { class: "flex items-center justify-start" }, [
            h(SButton, { size: "sm", variant: "outline", onClick: () => void bind(row.original) }, () =>
              t("directory.accounts.bindRole"),
            ),
          ]),
  },
]);
const { columnSizing, contentProps, setTableElement, updateColumnSizing } = useResizableTable(columns);

function statusLabel(status: Account["status"]) {
  return {
    ACCOUNT_STATUS_NORMAL: t("directory.accounts.normal"),
    ACCOUNT_STATUS_BANNED: t("directory.accounts.banned"),
    ACCOUNT_STATUS_CANCELLED: t("directory.accounts.cancelled"),
    ACCOUNT_STATUS_UNSPECIFIED: t("common.unknown"),
  }[status];
}
async function load() {
  loading.value = true;
  try {
    const [accounts, directory] = await Promise.all([
      adminApi.accounts({
        name: applied.value.name,
        nickname: applied.value.nickname,
        email: applied.value.email,
        phone: applied.value.phone,
        status: applied.value.status === allStatus ? "" : applied.value.status,
        page: page.value,
        size: pageSize.value,
      }),
      roles.value.length ? Promise.resolve(undefined) : adminApi.roles({ page: 1, size: 1000 }),
    ]);
    rows.value = accounts.rows;
    total.value = accounts.page.total;
    if (directory) roles.value = directory.rows;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "加载账号目录失败。");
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
  filters.value = { name: "", nickname: "", email: "", phone: "", status: allStatus };
  search();
}
async function bind(account: Account) {
  binding.value = account;
  roleSearch.value = "";
  roleStatusFilter.value = "all";
  roleBindingFilter.value = "all";
  selected.value = [];
  bindingOpen.value = true;
  bindingLoading.value = true;
  try {
    const assignedRoles = (await adminApi.accountRoles(account.id, { page: 1, size: 1000 })).rows;
    selected.value = assignedRoles.map((item) => item.role.id);
  } catch (error) {
    bindingOpen.value = false;
    toast.error(error instanceof Error ? error.message : "加载账号角色失败。");
  } finally {
    bindingLoading.value = false;
  }
}
function toggleRole(roleID: number, checked: boolean) {
  selected.value = checked
    ? [...new Set([...selected.value, roleID])]
    : selected.value.filter((id) => id !== roleID);
}
function selectVisibleRoles() {
  selected.value = [...new Set([...selected.value, ...visibleSelectableRoleIDs.value])];
}
function clearRoleSelection() {
  selected.value = [];
}
async function save() {
  if (!binding.value) return;
  saving.value = true;
  try {
    const roleIDs = [...new Set(selected.value)];
    await adminApi.setAccountRoles(binding.value.id, roleIDs.map((role_id) => ({ role_id })));
    bindingOpen.value = false;
    toast.success("账号角色已保存。");
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "保存失败。");
  } finally {
    saving.value = false;
  }
}

watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("directory.accounts.username") }}
          <SInput v-model="filters.name" :placeholder="t('directory.accounts.username')" />
        </label>
        <label>
          {{ t("directory.accounts.nickname") }}
          <SInput v-model="filters.nickname" :placeholder="t('directory.accounts.nickname')" />
        </label>
        <label>
          {{ t("directory.accounts.email") }}
          <SInput v-model="filters.email" :placeholder="t('directory.accounts.email')" />
        </label>
        <label>
          {{ t("directory.accounts.phone") }}
          <SInput v-model="filters.phone" :placeholder="t('directory.accounts.phone')" />
        </label>
        <label>
          {{ t("common.status") }}
          <SSelect :key="locale" v-model="filters.status" :items="statuses" />
        </label>
        <div class="directory-filter-actions" style="--directory-action-row: 2">
          <SButton type="button" variant="outline" @click="reset">{{ t("common.reset") }}</SButton>
          <SButton type="submit" :loading="loading">{{ t("common.search") }}</SButton>
        </div>
      </form>
    </SCard>
    <SCard class="directory-result-card" :ui="{ content: 'directory-result-content p-0' }">
      <div class="directory-table-toolbar">
        <h2>{{ t("directory.accounts.listTitle") }}</h2>
      </div>
      <STable
        :ref="setTableElement"
        :column-sizing="columnSizing"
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
        @update:column-sizing="updateColumnSizing"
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
      v-model:open="bindingOpen"
      :title="`${t('directory.accounts.bindRole')}：${binding?.name || ''}`"
      size="lg"
      :ui="{
        popup: 'flex h-[min(720px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-[840px] flex-col',
        content: 'flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-6',
        footer: 'shrink-0',
      }"
    >
      <div class="grid min-h-0 flex-1 grid-rows-[auto_auto_minmax(0,1fr)] gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm text-muted-foreground">
            {{ t("directory.bindings.selectedCount", { count: selected.length }) }}
            <span class="ml-2">{{ t("directory.bindings.protectedRootRole") }}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <SButton
              type="button"
              size="sm"
              variant="outline"
              :disabled="!visibleUnselectedRoleCount || bindingLoading"
              @click="selectVisibleRoles"
            >
              {{ t("directory.bindings.selectVisible") }}
            </SButton>
            <SButton type="button" size="sm" variant="outline" :disabled="!selected.length" @click="clearRoleSelection">
              {{ t("directory.bindings.clearSelection") }}
            </SButton>
          </div>
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label class="grid gap-1 text-sm">
            <span>{{ t("directory.bindings.searchRoles") }}</span>
            <SInput v-model="roleSearch" :placeholder="t('directory.bindings.searchRolesPlaceholder')" />
          </label>
          <label class="grid gap-1 text-sm">
            <span>{{ t("directory.bindings.resourceStatus") }}</span>
            <SSelect :key="`${locale}-role-status`" v-model="roleStatusFilter" :items="roleStatusOptions" />
          </label>
          <label class="grid gap-1 text-sm">
            <span>{{ t("directory.bindings.bindingStatus") }}</span>
            <SSelect :key="`${locale}-role-binding`" v-model="roleBindingFilter" :items="roleBindingOptions" />
          </label>
        </div>
        <div class="min-h-0 overflow-y-auto border-y" :aria-busy="bindingLoading">
          <p v-if="bindingLoading" class="py-8 text-center text-sm text-muted-foreground">
            {{ t("directory.bindings.loadingRoles") }}
          </p>
          <p v-else-if="!filteredRoleOptions.length" class="py-8 text-center text-sm text-muted-foreground">
            {{ t("directory.bindings.noMatchingRoles") }}
          </p>
          <template v-else>
            <label
              v-for="option in filteredRoleOptions"
              :key="option.id"
              class="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-2 last:border-b-0"
            >
              <SCheckbox
                :model-value="option.selected"
                :disabled="option.disabled"
                @update:model-value="toggleRole(option.value, Boolean($event))"
              />
              <span class="min-w-0">
                <span class="block truncate text-sm font-500">{{ option.name }}</span>
                <span class="block truncate text-xs text-muted-foreground">{{ option.description || "-" }}</span>
              </span>
              <span class="flex flex-wrap justify-end gap-1">
                <STag :color="option.enabled ? 'success' : 'secondary'" variant="soft">
                  {{ option.enabled ? t("common.enabled") : t("common.disabled") }}
                </STag>
                <STag v-if="option.protected" color="warning" variant="soft">
                  {{ t("directory.bindings.protected") }}
                </STag>
              </span>
            </label>
          </template>
        </div>
      </div>
      <template #footer>
        <SButton variant="outline" :disabled="saving" @click="bindingOpen = false">{{ t("common.cancel") }}</SButton>
        <SButton :loading="saving" :disabled="bindingLoading" @click="save">{{ t("common.save") }}</SButton>
      </template>
    </SDialog>
  </section>
</template>
