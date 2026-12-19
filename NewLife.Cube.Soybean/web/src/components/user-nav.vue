<script setup lang="ts">
/**
 * 用户导航（UserNav）——账户 / 指定用户上下文的路径级导航。
 *
 * - 本人账户：资料 / 账号安全 / 我的租户（多租户开启才显示）；
 * - 系统管理员查看指定用户：用户摘要 + 资料详情 / 关联账号 / 令牌 / OAuth 日志 / 操作日志 / 通知记录。
 * - 非系统管理员不能通过 ?userId= 进入他人的上下文；摘要失败只回退“用户 #id”。
 *
 * 业务规则在 `shared/user-nav.ts`；本组件只负责渲染、目标摘要和滚动边缘提示。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from '@/store/modules/auth';
import { getFieldValue } from '@/shared/field-lookup';
import { buildUserNavModel, type UserNavIcon } from '@/shared/user-nav';
import { localStg } from '@/utils/storage';
import { $t } from '@/locales';

defineOptions({ name: 'UserNav' });

interface TargetSummary {
  /** 显示名 */
  displayName: string;
  /** 登录账号 */
  name: string;
  /** 角色文本 */
  role: string;
}

const ICONS: Record<UserNavIcon, string> = {
  user: 'mdi:account-outline',
  lock: 'mdi:lock-outline',
  building: 'mdi:office-building-outline',
  link: 'mdi:link-variant',
  key: 'mdi:key-outline',
  clock: 'mdi:history',
  document: 'mdi:file-document-outline',
  bell: 'mdi:bell-outline'
};

const route = useRoute();
const authStore = useAuthStore();

const model = computed(() =>
  buildUserNavModel({
    path: route.path,
    query: route.query as Record<string, unknown>,
    params: route.params as Record<string, unknown>,
    currentUserId: Number(authStore.cubeInfo.id) || 0,
    isSystemAdmin: authStore.cubeInfo.isSystemAdmin === true,
    enableTenant: authStore.cubeInfo.enableTenant === true
  })
);

/* ---------------- 目标用户摘要（仅管理员上下文） ---------------- */

const targetSummary = ref<TargetSummary | null>(null);
const targetLoading = ref(false);
let targetRequestSeq = 0;

/**
 * 读取目标用户的最小摘要；只取显示名 / 账号 / 角色，不拉取或展示敏感字段。
 *
 * 直接走 fetch 而不使用 cubeApi 的错误提示：摘要只是导航辅助，404 / 403 / 网络失败
 * 都必须静默退回“用户 #id”，不能弹出全局错误或阻塞页面。
 */
async function fetchTargetSummary(targetId: number): Promise<TargetSummary | null> {
  const token = localStg.get('token');
  if (!token) return null;
  try {
    const response = await fetch(`/api/Admin/User/${encodeURIComponent(String(targetId))}`, {
      method: 'GET',
      credentials: 'include',
      headers: { Authorization: `bearer ${token}`, Accept: 'application/json' }
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { code?: number; data?: Record<string, unknown> };
    if (body?.code !== 0 || !body.data) return null;
    const record = body.data;
    return {
      displayName: String(getFieldValue(record, 'displayName') ?? '').trim(),
      name: String(getFieldValue(record, 'name') ?? '').trim(),
      role: String(getFieldValue(record, 'roleNames') ?? getFieldValue(record, 'roleName') ?? '').trim()
    };
  } catch {
    return null;
  }
}

watch(
  () => (model.value?.kind === 'user' ? model.value.targetId : 0),
  async targetId => {
    const seq = ++targetRequestSeq;
    targetSummary.value = null;
    targetLoading.value = false;
    if (!targetId) return;

    targetLoading.value = true;
    try {
      const summary = await fetchTargetSummary(targetId);
      if (seq === targetRequestSeq) targetSummary.value = summary;
    } finally {
      if (seq === targetRequestSeq) targetLoading.value = false;
    }
  },
  { immediate: true }
);

const targetTitle = computed(() => {
  const summary = targetSummary.value;
  const name = summary?.displayName || summary?.name;
  if (name) return name;
  const id = model.value?.kind === 'user' ? model.value.targetId : 0;
  return $t('page.userNav.userFallback', { id: String(id) });
});

const targetMeta = computed(() => {
  const summary = targetSummary.value;
  if (!summary) return '';
  const parts = [summary.name ? `@${summary.name}` : '', summary.role].filter(Boolean);
  return parts.join(' · ');
});

const targetInitial = computed(() => {
  const summary = targetSummary.value;
  const text = (summary?.displayName || summary?.name || '').trim();
  return (text ? Array.from(text)[0] : '#').toUpperCase();
});

/* ---------------- 横向滚动与渐隐提示 ---------------- */

const scrollRef = ref<HTMLElement | null>(null);
const edges = reactive({ left: false, right: false });
let resizeObserver: ResizeObserver | null = null;

function updateEdges() {
  const el = scrollRef.value;
  if (!el) {
    edges.left = false;
    edges.right = false;
    return;
  }
  const max = el.scrollWidth - el.clientWidth;
  edges.left = el.scrollLeft > 1;
  edges.right = max > 1 && el.scrollLeft < max - 1;
}

function refreshEdges() {
  nextTick(updateEdges);
}

watch(
  () => [model.value?.kind, model.value?.targetId, model.value?.items.map(item => item.key).join(',')],
  refreshEdges
);
watch([targetTitle, targetMeta], refreshEdges);

onMounted(() => {
  refreshEdges();
  if (typeof ResizeObserver !== 'undefined' && scrollRef.value) {
    resizeObserver = new ResizeObserver(updateEdges);
    resizeObserver.observe(scrollRef.value);
  }
  window.addEventListener('resize', updateEdges);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  window.removeEventListener('resize', updateEdges);
});
</script>

<template>
  <nav
    v-if="model"
    class="user-nav"
    :class="[`is-${model.kind}`, { 'is-loading': targetLoading }]"
    :aria-label="$t('page.userNav.ariaLabel')"
    :aria-busy="model.kind === 'user' && targetLoading ? 'true' : undefined"
    data-testid="user-nav"
    :data-user-nav-kind="model.kind"
    :data-target-id="model.targetId || undefined"
  >
    <div v-if="model.kind === 'user'" class="user-nav__context">
      <RouterLink
        class="user-nav__back"
        to="/Admin/User"
        :aria-label="$t('page.userNav.backToUsers')"
        :title="$t('page.userNav.backToUsers')"
        data-testid="user-nav-back"
      >
        <SvgIcon icon="mdi:arrow-left" />
      </RouterLink>
      <span class="user-nav__avatar" aria-hidden="true">{{ targetInitial }}</span>
      <div class="user-nav__target">
        <span class="user-nav__eyebrow">{{ $t('page.userNav.adminContext') }}</span>
        <strong class="user-nav__name" :title="targetTitle" data-testid="user-nav-target-name">
          {{ targetTitle }}
        </strong>
        <span v-if="targetMeta" class="user-nav__meta" :title="targetMeta">{{ targetMeta }}</span>
      </div>
      <span class="user-nav__id" aria-hidden="true">#{{ model.targetId }}</span>
    </div>

    <div v-else class="user-nav__account">
      <span class="user-nav__icon" aria-hidden="true">
        <SvgIcon icon="mdi:account-outline" />
      </span>
      <span class="user-nav__account-copy">
        <span class="user-nav__eyebrow">{{ $t('page.userNav.accountEyebrow') }}</span>
        <strong class="user-nav__name">{{ $t('page.userNav.accountTitle') }}</strong>
      </span>
    </div>

    <div
      class="user-nav__scroll-wrap"
      :class="{ 'is-scroll-left': edges.left, 'is-scroll-right': edges.right }"
    >
      <div ref="scrollRef" class="user-nav__scroll" role="list" @scroll.passive="updateEdges">
        <RouterLink
          v-for="item in model.items"
          :key="item.key"
          :to="{ path: item.path, query: item.query }"
          class="user-nav__item"
          :class="{ 'is-active': item.active }"
          :aria-current="item.active ? 'page' : undefined"
          :data-user-nav-key="item.key"
          role="listitem"
        >
          <SvgIcon :icon="ICONS[item.icon]" class="user-nav__item-icon" />
          <span>{{ $t(item.labelKey as App.I18n.I18nKey) }}</span>
        </RouterLink>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.user-nav {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  margin: 12px 16px 0;
  padding: 8px 10px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
}

.user-nav__context {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 380px;
  padding-inline-end: 12px;
  border-inline-end: 1px solid var(--el-border-color-lighter);
}

.user-nav__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 7px;
  color: var(--el-text-color-regular);
  text-decoration: none;
  transition:
    color var(--el-transition-duration-fast),
    background-color var(--el-transition-duration-fast);
}

.user-nav__back:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.user-nav__back:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.user-nav__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 14px;
  font-weight: 600;
}

.user-nav__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 9px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 14px;
}

.user-nav__target,
.user-nav__account-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  line-height: 1.35;
}

.user-nav__target {
  width: 180px;
  max-width: 100%;
}

.user-nav__account {
  display: flex;
  align-items: center;
  gap: 9px;
  flex: none;
  padding-inline: 2px 9px;
}

.user-nav__eyebrow {
  color: var(--el-text-color-secondary);
  font-size: 10.5px;
  letter-spacing: 0.05em;
  white-space: nowrap;
}

.user-nav__name {
  display: block;
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-nav__meta {
  display: block;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-nav__id {
  display: inline-flex;
  align-items: center;
  height: 22px;
  flex: none;
  padding: 0 7px;
  border-radius: 11px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.user-nav__scroll-wrap {
  position: relative;
  flex: 1 1 280px;
  min-width: 0;
}

.user-nav__scroll-wrap.is-scroll-left::before,
.user-nav__scroll-wrap.is-scroll-right::after {
  position: absolute;
  inset-block: 0;
  z-index: 2;
  width: 24px;
  content: '';
  pointer-events: none;
}

.user-nav__scroll-wrap.is-scroll-left::before {
  inset-inline-start: 0;
  background: linear-gradient(to right, var(--el-bg-color), transparent);
}

.user-nav__scroll-wrap.is-scroll-right::after {
  inset-inline-end: 0;
  background: linear-gradient(to left, var(--el-bg-color), transparent);
}

.user-nav__scroll {
  display: flex;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 1px;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}

.user-nav__scroll::-webkit-scrollbar {
  display: none;
}

.user-nav__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  flex: none;
  padding: 0 12px;
  box-sizing: border-box;
  border-radius: 7px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  scroll-snap-align: start;
  transition:
    color var(--el-transition-duration-fast),
    background-color var(--el-transition-duration-fast);
}

.user-nav__item:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.user-nav__item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.user-nav__item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.user-nav__item.is-active::after {
  position: absolute;
  inset-inline: 12px;
  bottom: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--el-color-primary);
  content: '';
}

.user-nav__item-icon {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.user-nav__item.is-active .user-nav__item-icon {
  color: var(--el-color-primary);
}

@media (max-width: 760px) {
  .user-nav.is-user {
    align-items: stretch;
    flex-wrap: wrap;
    row-gap: 8px;
  }

  .user-nav.is-user .user-nav__context {
    flex: 1 1 100%;
    max-width: none;
    padding-inline-end: 0;
    border-inline-end: 0;
  }

  .user-nav.is-user .user-nav__scroll-wrap {
    flex: 1 1 100%;
  }

  .user-nav.is-account .user-nav__account {
    display: none;
  }

  .user-nav.is-account .user-nav__scroll-wrap {
    flex: 1 1 100%;
  }

  .user-nav__target {
    width: auto;
    flex: 1;
  }
}
</style>
