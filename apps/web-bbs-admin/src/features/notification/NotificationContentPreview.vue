<script setup lang="ts">
import NotificationMarkdownPreview from "./NotificationMarkdownPreview.vue";

defineProps<{
  content: string;
  mode: "text" | "markdown" | "html";
  title: string;
}>();
</script>

<template>
  <NotificationMarkdownPreview v-if="mode === 'markdown'" :markdown="content" class="notification-content-rendered" />
  <iframe
    v-else-if="mode === 'html'"
    class="notification-content-rendered notification-content-rendered--html"
    :title="title"
    sandbox=""
    :srcdoc="content"
  />
  <pre v-else class="notification-content-preview">{{ content }}</pre>
</template>

<style>
.notification-content-preview {
  max-height: min(65vh, 560px);
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--muted);
  padding: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

.notification-content-rendered {
  display: block;
  width: 100%;
  min-height: 260px;
  max-height: min(65vh, 560px);
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--background);
}

.notification-content-rendered--html {
  height: 420px;
}
</style>
