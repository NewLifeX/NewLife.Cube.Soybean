<script setup lang="ts">
import { computed } from 'vue';
import type { VNode } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/store/modules/auth';
import { useRouterPush } from '@/hooks/common/router';
import { useSvgIcon } from '@/hooks/common/icon';
import { $t } from '@/locales';

defineOptions({ name: 'UserAvatar' });

const authStore = useAuthStore();
const router = useRouter();
const { routerPushByKey, toLogin } = useRouterPush();
const { SvgIconVNode } = useSvgIcon();

type DropdownKey = 'workbench' | 'profile' | 'security' | 'tenants' | 'logout';

type DropdownOption = {
  key: DropdownKey;
  label: string;
  icon?: () => VNode;
};

const displayName = computed(
  () => String(authStore.cubeInfo.displayName || authStore.cubeInfo.name || authStore.userInfo.userName || '')
);

const roleText = computed(() => {
  const value = authStore.cubeInfo.roleName as unknown;
  if (Array.isArray(value)) return value.map(String).join('、');
  return typeof value === 'string' ? value : '';
});

/** 头像：绝对地址/站点路径原样使用，否则走后端头像接口 */
const avatarUrl = computed(() => {
  const value = String(authStore.cubeInfo.avatar ?? '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('/') || value.startsWith('data:')) return value;
  return `/Cube/Avatar?id=${encodeURIComponent(String(authStore.cubeInfo.id ?? ''))}`;
});

const online = computed(() => authStore.cubeInfo.online === true);

const options = computed<DropdownOption[]>(() => [
  {
    label: $t('page.shell.workbench'),
    key: 'workbench',
    icon: SvgIconVNode({ icon: 'mdi:view-dashboard-outline', fontSize: 18 })
  },
  {
    label: $t('page.shell.profile'),
    key: 'profile',
    icon: SvgIconVNode({ icon: 'ph:user-circle', fontSize: 18 })
  },
  {
    label: $t('page.shell.security'),
    key: 'security',
    icon: SvgIconVNode({ icon: 'ph:shield-check', fontSize: 18 })
  },
  ...(authStore.cubeInfo.enableTenant === true
    ? [
        {
          label: $t('page.userNav.accountTenants'),
          key: 'tenants' as const,
          icon: SvgIconVNode({ icon: 'mdi:office-building-outline', fontSize: 18 })
        }
      ]
    : []),
  {
    label: $t('common.logout'),
    key: 'logout',
    icon: SvgIconVNode({ icon: 'ph:sign-out', fontSize: 18 })
  }
]);

function logout() {
  window.$messageBox
    ?.confirm($t('common.logoutConfirm'), $t('common.tip'), {
      confirmButtonText: $t('common.confirm'),
      cancelButtonText: $t('common.cancel'),
      type: 'warning'
    })
    .then(() => {
      authStore.resetStore();
    });
}

function handleDropdown(key: DropdownKey) {
  if (key === 'logout') logout();
  else if (key === 'profile') router.push('/profile');
  else if (key === 'security') router.push('/profile/security');
  else if (key === 'tenants') router.push('/profile/tenants');
  else if (key === 'workbench') router.push('/workbench');
  else routerPushByKey(key);
}

function loginOrRegister() {
  toLogin();
}
</script>

<template>
  <ElButton v-if="!authStore.isLogin" text @click="loginOrRegister">
    {{ $t('page.login.common.loginOrRegister') }}
  </ElButton>

  <ElDropdown v-else class="user-menu-trigger px-10px" trigger="click" @command="handleDropdown">
    <template #dropdown>
      <ElDropdownMenu>
        <div class="user-menu__head">
          <ElAvatar :size="40" :src="avatarUrl || undefined">
            <SvgIcon v-if="!avatarUrl" icon="mdi:account" />
          </ElAvatar>
          <div class="min-w-0 flex-1">
            <div class="truncate font-600">{{ displayName || $t('page.shell.profile') }}</div>
            <div class="mt-2px text-12px text-[var(--el-text-color-secondary)]">
              <span v-if="roleText" class="truncate">{{ roleText }}</span>
              <span v-else>{{ authStore.cubeInfo.name }}</span>
            </div>
            <div class="mt-4px flex-y-center gap-4px text-12px">
              <span class="user-menu__dot" :class="{ 'user-menu__dot--offline': !online }" />
              <span>{{ online ? $t('page.shell.online') : $t('page.shell.offline') }}</span>
            </div>
          </div>
        </div>
        <ElDropdownItem
          v-for="{ key, label, icon } in options"
          :key="key"
          class="mx-4px my-1px rounded-6px"
          :icon="icon"
          :command="key"
          :divided="key === 'logout'"
        >
          {{ label }}
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
    <div class="flex-y-center gap-8px">
      <ElAvatar :size="30" :src="avatarUrl || undefined">
        <SvgIcon v-if="!avatarUrl" icon="ph:user-circle" />
      </ElAvatar>
      <div class="hidden min-w-0 sm:block">
        <div class="max-w-140px truncate text-14px font-medium">{{ displayName }}</div>
        <div v-if="roleText" class="max-w-140px truncate text-11px text-[var(--el-text-color-secondary)]">
          {{ roleText }}
        </div>
      </div>
    </div>
  </ElDropdown>
</template>

<style scoped>
.user-menu__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 220px;
  padding: 8px 12px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  margin-bottom: 4px;
}

.user-menu__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-success);
}

.user-menu__dot--offline {
  background: var(--el-text-color-placeholder);
}
</style>
