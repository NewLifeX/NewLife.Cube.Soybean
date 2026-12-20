<script lang="ts" setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useRouterPush } from '@/hooks/common/router';
import { useAuthStore } from '@/store/modules/auth';
import { $t } from '@/locales';

defineOptions({ name: 'ExceptionBase' });

type ExceptionType = '403' | '404' | '500';

interface Props {
  /**
   * Exception type
   *
   * - 403: no permission
   * - 404: not found
   * - 500: service error
   */
  type: ExceptionType;
}

const props = defineProps<Props>();

const { routerPushByKey } = useRouterPush();
const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const iconMap: Record<ExceptionType, string> = {
  '403': 'no-permission',
  '404': 'not-found',
  '500': 'service-error'
};

const icon = computed(() => iconMap[props.type]);

/** 租户内无权限时告知当前租户，关闭 TenantDeniedTip 或未登录时不泄露 */
const tenantName = computed(() => {
  if (props.type !== '403') return '';
  const info = authStore.cubeInfo;
  if (!info?.tenantId || info.tenantDeniedTip === false) return '';
  return String(info.tenantName || info.tenantCode || '');
});

/** 开启多租户时提供「切换租户」出口 */
const canSwitchTenant = computed(() => props.type === '403' && authStore.cubeInfo.enableTenant === true);

/** 真实所需权限：仅接受路由 query 传入的安全短文本 */
const requiredPermission = computed(() => {
  if (props.type !== '403') return '';
  const raw = route.query.permission;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim().slice(0, 120) : '';
});
</script>

<template>
  <div class="size-full min-h-520px flex-col-center gap-24px overflow-hidden">
    <div class="flex text-400px text-primary">
      <SvgIcon :local-icon="icon" />
    </div>
    <div v-if="type === '403' && (tenantName || requiredPermission)" class="exception-hints">
      <p v-if="tenantName">{{ $t('page.auth.forbiddenTenantHint', { name: tenantName }) }}</p>
      <p v-if="requiredPermission">
        {{ $t('page.auth.requiredPermission') }}
        <code>{{ requiredPermission }}</code>
      </p>
    </div>
    <div class="flex gap-12px">
      <ElButton type="primary" @click="routerPushByKey('root')">{{ $t('common.backToHome') }}</ElButton>
      <ElButton v-if="canSwitchTenant" @click="router.push('/profile/tenants')">
        {{ $t('page.auth.switchTenant') }}
      </ElButton>
    </div>
  </div>
</template>

<style scoped>
.exception-hints {
  max-width: 560px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.7;
  text-align: center;
}

.exception-hints code {
  padding: 2px 6px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
</style>
