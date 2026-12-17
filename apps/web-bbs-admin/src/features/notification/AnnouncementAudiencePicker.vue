<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { SAvatar, SButton, SCheckbox, SInput, SSkeleton, toast } from "@vean/ui";
import { useI18n } from "vue-i18n";
import DirectoryPagination from "@/components/DirectoryPagination.vue";
import { adminSdk } from "@/services/admin-sdk";
import { usePreferencesStore } from "@/stores/preferences";
import { createLatestRequest } from "@/shared/latest-request";

const props = defineProps<{ channel: "station" | "email"; modelValue: string[] }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const { t } = useI18n();
const pageSize = computed(() => usePreferencesStore().settings.pageSize);
const query = ref({ name: "", email: "", phone: "" });
const page = ref(1);
const total = ref(0);
const rows = ref<any[]>([]);
const accountsById = ref<Record<string, any>>({});
const loading = ref(false);
const request = createLatestRequest();
const selected = computed(() => props.modelValue.map((id) => accountsById.value[id] || { id, name: id }));
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

function avatarUrl(account: any) {
  const name = account.name || account.nickname || account.id;
  return `/api/bbs/v1/user/account/avatar?name=${encodeURIComponent(name)}`;
}

async function load() {
  const requestId = request.begin();
  loading.value = true;
  try {
    const result = await adminSdk.accounts.pageAccounts({
      pageAccountsReq: {
        name: query.value.name || undefined,
        email: query.value.email || undefined,
        phone: query.value.phone || undefined,
        page: { page: String(page.value), size: String(pageSize.value) },
      },
    });
    if (!request.isCurrent(requestId)) return;
    rows.value = (result.rows || []).map((item) => ({
      id: item.id || "",
      name: item.name || "",
      nickname: item.nickname,
      email: item.email,
      phone: item.phone,
    }));
    accountsById.value = {
      ...accountsById.value,
      ...Object.fromEntries(rows.value.filter((item) => item.id).map((item) => [item.id, item])),
    };
    total.value = Number(result.page?.total || 0);
  } catch (error) {
    if (request.isCurrent(requestId))
      toast.error(error instanceof Error ? error.message : t("directory.notification.loadAccountsFailed"));
  } finally {
    if (request.isCurrent(requestId)) loading.value = false;
  }
}

function search() {
  if (page.value !== 1) page.value = 1;
  else void load();
}

function reset() {
  query.value = { name: "", email: "", phone: "" };
  search();
}

function toggle(account: any, checked: boolean) {
  if (checked && props.channel === "email" && !account.email?.trim()) return;
  accountsById.value[account.id] = account;
  emit(
    "update:modelValue",
    checked ? [...new Set([...props.modelValue, account.id])] : props.modelValue.filter((id) => id !== account.id),
  );
}

function remove(id: string) {
  emit(
    "update:modelValue",
    props.modelValue.filter((value) => value !== id),
  );
}

watch([page, pageSize], () => void load(), { immediate: true });
</script>

<template>
  <div class="grid gap-3 rounded border p-3">
    <form class="grid grid-cols-1 gap-3 sm:grid-cols-3" @submit.prevent="search">
      <label class="grid gap-1 text-sm">{{ t("directory.accounts.username") }}<SInput v-model="query.name" /></label>
      <label class="grid gap-1 text-sm">{{ t("directory.accounts.email") }}<SInput v-model="query.email" /></label>
      <label class="grid gap-1 text-sm">{{ t("directory.accounts.phone") }}<SInput v-model="query.phone" /></label>
      <div class="sm:col-span-3 flex justify-end gap-2">
        <SButton type="button" size="sm" variant="outline" :disabled="loading" @click="reset">
{{
          t("common.reset")
        }}
</SButton>
        <SButton type="submit" size="sm" :loading="loading">{{ t("common.search") }}</SButton>
      </div>
    </form>
    <div v-if="selected.length" class="grid gap-2">
      <div class="flex items-center justify-between text-xs text-muted-foreground">
        <span>{{ t("directory.notification.selectedAccountsHeading") }}</span>
        <span>{{ selected.length }}</span>
      </div>
      <div class="flex max-h-24 flex-wrap gap-2 overflow-auto">
        <span
          v-for="account in selected"
          :key="account.id"
          class="inline-flex max-w-full items-center gap-1 rounded border px-2 py-1 text-xs"
        >
          <SAvatar
            :src="avatarUrl(account)"
            :fallback-label="account.name || account.nickname || account.id"
            size="xs"
          />
          <span class="max-w-56 truncate">{{ account.name || account.id }}</span>
          <span v-if="account.nickname" class="max-w-36 truncate text-muted-foreground">{{ account.nickname }}</span>
          <span v-if="channel === 'email' && account.email" class="max-w-56 truncate text-muted-foreground">{{
            account.email
          }}</span>
          <SButton
            type="button"
            variant="ghost"
            size="sm"
            class="h-5 w-5 shrink-0 p-0"
            :aria-label="t('directory.notification.removeSelectedAccount', { name: account.name || account.id })"
            @click="remove(account.id)"
          >
            <Icon icon="lucide:x" />
          </SButton>
        </span>
      </div>
    </div>
    <div class="max-h-52 overflow-auto border-y">
      <div v-if="loading" class="space-y-3 p-3" aria-live="polite">
        <SSkeleton v-for="index in 4" :key="index" class="h-5 w-full" />
      </div>
      <label
        v-for="account in loading ? [] : rows"
        :key="account.id"
        class="grid min-h-11 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-2 last:border-0"
      >
        <SCheckbox
          :model-value="props.modelValue.includes(account.id)"
          :disabled="channel === 'email' && !account.email?.trim()"
          @update:model-value="toggle(account, Boolean($event))"
        />
        <SAvatar :src="avatarUrl(account)" :fallback-label="account.name || account.nickname || account.id" size="sm" />
        <span class="truncate text-sm"
          >{{ account.name
          }}<span v-if="account.nickname" class="ml-2 text-muted-foreground">{{ account.nickname }}</span></span
        >
        <span class="text-xs text-muted-foreground">{{
          channel === "email"
            ? account.email || t("directory.notification.emailRequired")
            : account.email || account.phone
        }}</span>
      </label>
      <p v-if="!loading && !rows.length" class="p-4 text-center text-sm text-muted-foreground">
        {{ t("directory.notification.noAccounts") }}
      </p>
    </div>
    <DirectoryPagination
      v-model:page="page"
      :total="total"
      :page-count="pageCount"
      :range-start="total ? (page - 1) * pageSize + 1 : 0"
      :range-end="Math.min(total, page * pageSize)"
      :disabled="loading"
      @page-size-change="page = 1"
    />
  </div>
</template>
