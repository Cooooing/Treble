<script setup lang="ts">
import { Icon } from "@iconify/vue";
import { computed } from "vue";
import { useAuthStore } from "@/stores/auth";

defineOptions({ name: "HomePage" });

const auth = useAuthStore();
const greetingName = computed(() => auth.principal?.roles[0]?.name || "管理员");
const indicators = [
  { label: "管理账号", value: "--", icon: "lucide:users-round", tone: "blue" },
  { label: "启用角色", value: "--", icon: "lucide:shield-check", tone: "violet" },
  { label: "功能权限", value: "--", icon: "lucide:layout-panel-top", tone: "cyan" },
  { label: "接口目录", value: "--", icon: "lucide:braces", tone: "orange" },
];
</script>

<template>
  <section class="home-page">
    <div class="home-welcome">
      <div class="home-avatar">{{ greetingName.slice(0, 1).toUpperCase() }}</div>
      <div>
        <h1>你好，{{ greetingName }}。</h1>
        <p>管理台已就绪，业务数据将在接入后展示。</p>
      </div>
      <dl>
        <div>
          <dt>账号</dt>
          <dd>--</dd>
        </div>
        <div>
          <dt>待办</dt>
          <dd>--</dd>
        </div>
        <div>
          <dt>消息</dt>
          <dd>--</dd>
        </div>
      </dl>
    </div>
    <div class="home-indicators">
      <article v-for="item in indicators" :key="item.label" class="home-indicator" :class="`is-${item.tone}`">
        <span>{{ item.label }}</span
        ><Icon :icon="item.icon" /><strong>{{ item.value }}</strong>
      </article>
    </div>
    <div class="home-panels">
      <article class="home-panel home-empty-chart">
        <header>
          <h2>数据概览</h2>
          <span>暂无数据</span>
        </header>
        <div class="home-empty">
          <Icon icon="lucide:chart-no-axes-combined" />
          <p>尚未接入统计数据</p>
        </div>
      </article>
      <article class="home-panel home-empty-chart">
        <header>
          <h2>内容分布</h2>
          <span>暂无数据</span>
        </header>
        <div class="home-empty">
          <Icon icon="lucide:pie-chart" />
          <p>尚未接入统计数据</p>
        </div>
      </article>
      <article class="home-panel home-news">
        <header>
          <h2>系统动态</h2>
          <span>暂无数据</span>
        </header>
        <div class="home-empty">
          <Icon icon="lucide:inbox" />
          <p>暂无管理台动态</p>
        </div>
      </article>
      <article class="home-panel home-news">
        <header>
          <h2>快捷入口</h2>
          <span>暂无数据</span>
        </header>
        <div class="home-empty">
          <Icon icon="lucide:rocket" />
          <p>后续按业务配置</p>
        </div>
      </article>
    </div>
  </section>
</template>
