<script setup lang="ts">
import { computed, ref } from "vue";
import {
  Activity,
  ClipboardList,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  UserRoundCog,
  X,
} from "lucide-vue-next";
import { clearAdminTokens, getAdminAccessToken } from "./services/adminTokens";

type View = "overview" | "moderation" | "identity" | "access" | "audit";

const menuOpen = ref(false);
const currentView = ref<View>("overview");
const isAuthenticated = ref(Boolean(getAdminAccessToken()));
const navItems: Array<{ id: View; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "运行概览", icon: Activity },
  { id: "moderation", label: "内容治理", icon: ShieldCheck },
  { id: "identity", label: "账号与风险", icon: UserRoundCog },
  { id: "access", label: "权限管理", icon: KeyRound },
  { id: "audit", label: "审计记录", icon: ClipboardList },
];

const activeLabel = computed(() => navItems.find((item) => item.id === currentView.value)?.label || "运行概览");

function selectView(view: View) {
  currentView.value = view;
  menuOpen.value = false;
}

function signOut() {
  clearAdminTokens();
  isAuthenticated.value = false;
}
</script>

<template>
  <div class="app-shell" :class="{ 'menu-open': menuOpen }">
    <button class="mobile-menu" type="button" aria-label="打开导航" @click="menuOpen = !menuOpen">
      <X v-if="menuOpen" :size="20" aria-hidden="true" />
      <Menu v-else :size="20" aria-hidden="true" />
    </button>

    <aside class="sidebar" aria-label="管理导航">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">B</span>
        <span>Bass 管理台</span>
      </div>
      <nav>
        <button
          v-for="item in navItems"
          :key="item.id"
          type="button"
          class="nav-item"
          :class="{ active: currentView === item.id }"
          :aria-current="currentView === item.id ? 'page' : undefined"
          @click="selectView(item.id)"
        >
          <component :is="item.icon" :size="18" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </button>
      </nav>
      <p class="realm-label">认证域：bbs_admin</p>
    </aside>

    <main>
      <header class="topbar">
        <div>
          <p class="eyebrow">受限操作面</p>
          <h1>{{ activeLabel }}</h1>
        </div>
        <button v-if="isAuthenticated" class="logout" type="button" @click="signOut">
          <LogOut :size="17" aria-hidden="true" />
          退出
        </button>
      </header>

      <section class="notice" role="status">
        <ShieldCheck :size="19" aria-hidden="true" />
        <div>
          <strong>管理 BFF 契约尚未发布</strong>
          <p>界面、同源 API 入口与令牌隔离已就绪。业务数据、菜单权限与处置操作将在 bff_bbs_admin 发布契约后接入。</p>
        </div>
      </section>

      <section class="content" aria-labelledby="workspace-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">{{ currentView === "overview" ? "平台控制面" : "功能模块" }}</p>
            <h2 id="workspace-title">{{ activeLabel }}</h2>
          </div>
          <span class="status-tag">等待服务契约</span>
        </div>

        <div v-if="currentView === 'overview'" class="readiness-grid">
          <article>
            <span>静态应用</span>
            <strong>已就绪</strong>
            <p>Vite CSR 构建物可由 Caddy 或 Nginx 直接托管。</p>
          </article>
          <article>
            <span>认证边界</span>
            <strong>已隔离</strong>
            <p>仅使用 bbs_admin token 域，access token 不持久化。</p>
          </article>
          <article>
            <span>权限判定</span>
            <strong>服务端负责</strong>
            <p>前端不会作角色、权限或业务状态判断。</p>
          </article>
        </div>

        <article v-else class="empty-module">
          <component :is="navItems.find((item) => item.id === currentView)?.icon" :size="26" aria-hidden="true" />
          <h3>{{ activeLabel }}尚未连接</h3>
          <p>等待 bff_bbs_admin 提供对应 API、权限视图和审计事件后启用该模块。</p>
        </article>
      </section>
    </main>
  </div>
</template>
