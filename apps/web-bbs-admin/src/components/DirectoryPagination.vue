<script setup lang="ts">
import { computed } from "vue";
import { SPagination, SSelect } from "@vean/ui";
import { useI18n } from "vue-i18n";
import { pageSizeOptions, usePreferencesStore } from "@/stores/preferences";

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    page: number;
    pageCount: number;
    rangeEnd: number;
    rangeStart: number;
    total: number;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  pageSizeChange: [pageSize: number];
  "update:page": [page: number];
}>();

const preferences = usePreferencesStore();
const { t } = useI18n();
const pageSize = computed(() => preferences.settings.pageSize);
const pageSizeItems = computed(() =>
  pageSizeOptions.map((size) => ({
    label: t("common.pageSize", { size }),
    value: size,
  })),
);
const summary = computed(() =>
  t("common.paginationSummary", {
    total: props.total,
    page: props.page,
    pageCount: props.pageCount,
    start: props.rangeStart,
    end: props.rangeEnd,
  }),
);

function updatePageSize(value: number | string) {
  const nextPageSize = Number(value);

  if (nextPageSize === pageSize.value) return;

  preferences.setPageSize(nextPageSize);
  emit("pageSizeChange", nextPageSize);
}
</script>

<template>
  <footer class="directory-pagination">
    <p class="directory-pagination-summary">{{ summary }}</p>
    <div class="directory-pagination-actions">
      <SSelect
        :model-value="pageSize"
        :items="pageSizeItems"
        size="sm"
        class="directory-page-size"
        @update:model-value="updatePageSize"
      />
      <SPagination
        :page="page"
        :page-size="pageSize"
        :total="total"
        :disabled="disabled"
        :show-first-or-last="false"
        action-variant
        @update:page="emit('update:page', $event)"
      />
    </div>
  </footer>
</template>
