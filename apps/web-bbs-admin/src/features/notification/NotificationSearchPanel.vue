<script setup lang="ts">
import { SButton, SCard } from "@vean/ui";

defineProps<{
  loading: boolean;
  resetLabel: string;
  searchLabel: string;
}>();

defineEmits<{
  reset: [];
  search: [];
}>();
</script>

<template>
  <SCard class="directory-filter-card" :ui="{ content: 'overflow-visible p-5' }">
    <form class="directory-filter-form notification-search-form" @submit.prevent="$emit('search')">
      <slot />
      <div class="directory-filter-actions">
        <SButton type="button" variant="outline" @click="$emit('reset')">{{ resetLabel }}</SButton>
        <SButton type="submit" :loading="loading">{{ searchLabel }}</SButton>
      </div>
    </form>
  </SCard>
</template>
