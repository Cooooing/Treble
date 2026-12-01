<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SButton, SCard, SCheckbox, SDialog, SInput, SSelect, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { useResizableTable } from "@/composables/useResizableTable";
import { adminApi } from "@/services/admin-api";
import type { Account, Role } from "@/shared/types";
import { useAuthStore } from "@/stores/auth";
import { usePreferencesStore } from "@/stores/preferences";

const allStatus = "__all__";
const { t, locale } = useI18n();
const rows = ref<Account[]>([]);
const roles = ref<Role[]>([]);
const loading = ref(false);
const page = ref(1);
const total = ref(0);
const filters = ref({ keyword: "", status: allStatus });
const applied = ref({ ...filters.value });
const binding = ref<Account>();
const selected = ref<number[]>([]);
const bindingOpen = ref(false);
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
    label: role.name,
    value: role.id,
    disabled: role.name === rootRoleName.value || !role.enabled,
  })),
);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const rangeStart = computed(() => (total.value ? (page.value - 1) * pageSize.value + 1 : 0));
const rangeEnd = computed(() => Math.min(total.value, page.value * pageSize.value));
const columns = computed<TableColumn<Account>[]>(() => [
  {
    accessorKey: "name",
    header: t("directory.accounts.account"),
    size: 240,
    minSize: 160,
    resizable: true,
    cell: ({ row }) => h("span", { class: "font-600" }, row.original.name),
  },
  {
    accessorKey: "nickname",
    header: t("directory.accounts.nickname"),
    size: 210,
    minSize: 140,
    resizable: true,
    cell: ({ row }) => row.original.nickname || "-",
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
    cell: ({ row }) => (row.original.created_at ? new Date(row.original.created_at).toLocaleString() : "-"),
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
        : h(SButton, { size: "sm", variant: "outline", onClick: () => void bind(row.original) }, () =>
            t("directory.accounts.bindRole"),
          ),
  },
]);
const { columnSizing, contentProps, setTableElement } = useResizableTable(columns);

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
        keyword: applied.value.keyword,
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
  filters.value = { keyword: "", status: allStatus };
  search();
}
async function bind(account: Account) {
  binding.value = account;
  bindingOpen.value = true;
  try {
    selected.value = (await adminApi.accountRoles(account.id, { page: 1, size: 1000 })).rows
      .filter((role) => role.name !== rootRoleName.value)
      .map((role) => role.id);
  } catch (error) {
    bindingOpen.value = false;
    toast.error(error instanceof Error ? error.message : "加载账号角色失败。");
  }
}
function toggleRole(roleID: number, checked: boolean) {
  selected.value = checked ? [...selected.value, roleID] : selected.value.filter((id) => id !== roleID);
}
async function save() {
  if (!binding.value) return;
  saving.value = true;
  try {
    const current = (await adminApi.accountRoles(binding.value.id, { page: 1, size: 1000 })).rows
      .filter((role) => role.name !== rootRoleName.value)
      .map((role) => role.id);
    await Promise.all([
      ...selected.value.filter((id) => !current.includes(id)).map((id) => adminApi.grantRole(binding.value!.id, id)),
      ...current.filter((id) => !selected.value.includes(id)).map((id) => adminApi.revokeRole(binding.value!.id, id)),
    ]);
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
          {{ t("common.keyword") }}
          <SInput v-model="filters.keyword" :placeholder="t('directory.accounts.keywordPlaceholder')" />
        </label>
        <label>
          {{ t("common.status") }}
          <SSelect :key="locale" v-model="filters.status" :items="statuses" />
        </label>
        <div class="directory-filter-actions">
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
    <SDialog v-model:open="bindingOpen" :title="`${t('directory.accounts.bindRole')}：${binding?.name || ''}`">
      <p class="mb-4 text-sm text-muted-foreground">根角色不允许在此修改。</p>
      <div class="max-h-80 overflow-auto rounded-md border p-2">
        <label
          v-for="option in options"
          :key="option.value"
          class="flex min-h-10 items-center gap-3 rounded px-2 hover:bg-muted"
        >
          <SCheckbox
            :model-value="selected.includes(option.value)"
            :disabled="option.disabled"
            @update:model-value="toggleRole(option.value, Boolean($event))"
          />
          {{ option.label }}
        </label>
      </div>
      <template #footer>
        <SButton variant="outline" :disabled="saving" @click="bindingOpen = false">取消</SButton>
        <SButton :loading="saving" @click="save">保存</SButton>
      </template>
    </SDialog>
  </section>
</template>
