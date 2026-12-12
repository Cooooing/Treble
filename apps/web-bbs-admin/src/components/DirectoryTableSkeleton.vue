<script setup lang="ts">
import { SSkeleton } from "@vean/ui";

withDefaults(defineProps<{ columns?: number; rows?: number }>(), {
  columns: 6,
  rows: 8,
});
</script>

<template>
  <div class="directory-table-skeleton" role="status" aria-live="polite">
    <div class="directory-table-skeleton__row directory-table-skeleton__header" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }">
      <SSkeleton v-for="column in columns" :key="`header-${column}`" class="h-3 w-3/5" />
    </div>
    <div
      v-for="row in rows"
      :key="row"
      class="directory-table-skeleton__row"
      :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
    >
      <SSkeleton v-for="column in columns" :key="`${row}-${column}`" class="h-3 w-4/5" />
    </div>
  </div>
</template>

<style scoped>
.directory-table-skeleton {
  min-height: 420px;
  padding: 0 1rem;
}

.directory-table-skeleton__row {
  display: grid;
  align-items: center;
  gap: 1rem;
  min-height: 2.75rem;
  border-bottom: 1px solid hsl(var(--border));
}

.directory-table-skeleton__header {
  min-height: 2.5rem;
}
</style>
