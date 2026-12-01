<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { SButton, SCard, SInput, SSelect, STable, STag, toast, type TableColumn } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { useResizableTable } from "@/composables/useResizableTable";
import { adminApi } from "@/services/admin-api";
import type { Api } from "@/shared/types";
import { usePreferencesStore } from "@/stores/preferences";

const allFilter = "__all__";
const { t, locale } = useI18n();
const preferences = usePreferencesStore();
const rows = ref<Api[]>([]);
const loading = ref(false);
const filters = ref({ keyword: "", authorization: allFilter, active: allFilter });
const applied = ref({ ...filters.value });
const page = ref(1);
const total = ref(0);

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
const columns = computed<TableColumn<Api>[]>(() => [
  {
    accessorKey: "name",
    header: t("directory.apis.apiDescription"),
    size: 300,
    minSize: 180,
    resizable: true,
    cell: ({ row }) => h("span", { class: "font-600" }, row.original.name),
  },
  {
    accessorKey: "operation_code",
    header: t("directory.apis.operationCode"),
    size: 460,
    minSize: 240,
    resizable: true,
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
    fixed: "end",
    resizable: false,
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
]);
const { columnSizing, contentProps, setTableElement } = useResizableTable(columns);

async function load() {
  loading.value = true;
  try {
    const result = await adminApi.apis({
      active: applied.value.active === allFilter ? undefined : applied.value.active === "true",
      authorizationRequired:
        applied.value.authorization === allFilter ? undefined : applied.value.authorization === "true",
      keyword: applied.value.keyword,
      page: page.value,
      size: pageSize.value,
    });
    rows.value = result.rows;
    total.value = result.page.total;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "加载 API 目录失败。");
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
  filters.value = { keyword: "", authorization: allFilter, active: allFilter };
  search();
}

watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <section class="directory-page">
    <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
      <form class="directory-filter-form" @submit.prevent="search">
        <label>
          {{ t("common.keyword") }}
          <SInput v-model="filters.keyword" :placeholder="t('directory.apis.keywordPlaceholder')" />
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
  </section>
</template>
