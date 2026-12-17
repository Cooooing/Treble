<script setup lang="ts">
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue";
import { SButton, SCalendar, SCalendarRange, SDateField, SDateRangeField, SPopover, type DateRange } from "@vean/ui";
import { useI18n } from "vue-i18n";

const props = withDefaults(defineProps<{
  modelValue: DateRange;
  label: string;
  mode?: "range" | "single";
}>(), { mode: "range" });
const emit = defineEmits<{ (event: "update:modelValue", value: DateRange): void }>();
const { t, locale } = useI18n();
const open = ref(false);
const value = computed({ get: () => props.modelValue, set: (next: DateRange) => emit("update:modelValue", next) });
const singleValue = computed({
  get: () => value.value.start ?? undefined,
  set: (next: DateRange["start"]) => { value.value = { start: dateTime(next), end: null }; },
});

function dateTime(part?: DateRange["start"]): Date | null {
  if (!part) return null;
  if (part instanceof Date) return part;
  const result = new Date(part.date);
  if (part.time) result.setHours(part.time.getHours(), part.time.getMinutes(), part.time.getSeconds(), part.time.getMilliseconds());
  return result;
}

function dateOnly(part?: DateRange["start"]): Date | undefined {
  const result = dateTime(part);
  return result ? new Date(result.getFullYear(), result.getMonth(), result.getDate()) : undefined;
}

function withSelectedTime(date: DateRange["start"], previous: DateRange["start"]) {
  const picked = dateTime(date);
  const old = dateTime(previous);
  if (!picked) return null;
  if (date instanceof Date && date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0 && old) {
    picked.setHours(old.getHours(), old.getMinutes(), old.getSeconds(), old.getMilliseconds());
  }
  return picked;
}

function updateRange(range: DateRange) {
  value.value = {
    start: withSelectedTime(range.start, value.value.start),
    end: withSelectedTime(range.end, value.value.end),
  };
}

function updateSingleDate(date: DateRange["start"]) {
  value.value = { start: withSelectedTime(date, value.value.start), end: null };
}

function format(date?: DateRange["start"]) {
  return dateTime(date)?.toLocaleString(locale.value, {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }) || "";
}

const triggerText = computed(() => props.mode === "single"
  ? format(value.value.start) || props.label
  : `${format(value.value.start) || t("directory.scheduler.filterFrom")} – ${format(value.value.end) || t("directory.scheduler.filterTo")}`);
</script>

<template>
  <SPopover v-model:open="open" :show-arrow="false">
    <template #trigger>
      <SButton class="scheduler-date-range-trigger directory-date-time-trigger" variant="outline" :aria-label="label">
        <span>{{ triggerText }}</span>
        <Icon icon="lucide:calendar" />
      </SButton>
    </template>
    <div class="scheduler-date-time-popup" :class="{ 'scheduler-date-time-popup--single': mode === 'single' }">
      <SDateRangeField
        v-if="mode === 'range'"
        v-model="value"
        class="scheduler-date-time-field"
        :locale="locale"
        size="md"
        granularity="second"
        :hour-cycle="24"
        hide-time-zone
      />
      <SDateField
        v-else
        v-model="singleValue"
        class="scheduler-date-time-field"
        :locale="locale"
        size="md"
        granularity="second"
        :hour-cycle="24"
        hide-time-zone
      />
      <SCalendarRange
        v-if="mode === 'range'"
        :model-value="{ start: dateOnly(value.start), end: dateOnly(value.end) }"
        :locale="locale"
        :number-of-months="1"
        @update:model-value="updateRange"
      />
      <SCalendar
        v-else
        :model-value="dateOnly(value.start)"
        :locale="locale"
        @update:model-value="updateSingleDate"
      />
      <div class="scheduler-date-time-actions">
        <SButton type="button" size="sm" @click="open = false">{{ t("directory.scheduler.confirmSelection") }}</SButton>
      </div>
    </div>
  </SPopover>
</template>
