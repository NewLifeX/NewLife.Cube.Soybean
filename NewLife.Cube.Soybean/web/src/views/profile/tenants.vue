<script setup lang="ts">
/**
 * 我的租户 — 当前登录用户加入的租户列表。
 *
 * 数据来自 GET /Auth/Tenants（只返回本人成员关系，包含停用关系与停用租户）。
 * 支持切换租户与返回系统管理后台（仅系统管理员）；切换成功后整页刷新，菜单与数据随租户变化。
 */
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { TenantMembershipResult } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { $t } from '@/locales';

defineOptions({ name: 'ProfileTenantsPage' });

const router = useRouter();

const loading = ref(false);
const switching = ref(false);
const error = ref('');
const data = ref<TenantMembershipResult | null>(null);
const items = computed(() => data.value?.items ?? []);

/** 后端未填写的日期返回 0001-01-01，统一显示为占位符 */
function dateText(value?: string) {
  if (!value || value.startsWith('0001-01-01')) return '-';
  return value.replace('T', ' ').slice(0, 19);
}

function tenantLabel(row: { name?: unknown; code?: unknown; tenantId?: unknown }) {
  return String(row.name || row.code || '') || `#${String(row.tenantId ?? '')}`;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.tenants();
    if (res?.code === 0) {
      data.value = res.data ?? null;
    } else {
      error.value = res?.message || $t('page.tenants.loadFailed');
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : $t('page.tenants.loadFailed');
  } finally {
    loading.value = false;
  }
}

/** 切换租户：成功后整页刷新以更新菜单、权限与页面数据 */
async function switchTenant(tenantId: number) {
  if (switching.value || tenantId === data.value?.currentTenantId) return;
  switching.value = true;
  try {
    const res = await cubeApi.user.switchTenant(tenantId);
    if (res?.code === 0) {
      window.$message?.success($t('page.tenants.switchSuccess'));
      window.location.assign(import.meta.env.BASE_URL || '/');
    } else {
      window.$message?.error(res?.message || $t('page.tenants.switchFailed'));
    }
  } catch {
    // 请求层已对网络/业务错误统一提示
  } finally {
    switching.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="tenants-page">
    <div class="tenants-head">
      <div class="min-w-0">
        <h2 class="tenants-title">{{ $t('page.tenants.title') }}</h2>
        <p class="tenants-sub">{{ $t('page.tenants.subtitle') }}</p>
      </div>
      <ElButton @click="router.push('/profile')">
        <SvgIcon icon="mdi:arrow-left" class="mr-4px" />
        {{ $t('page.tenants.backProfile') }}
      </ElButton>
    </div>

    <ElAlert v-if="error" type="error" :closable="false" show-icon :title="error">
      <template #default>
        <ElButton size="small" class="mt-8px" @click="load">{{ $t('page.list.retry') }}</ElButton>
      </template>
    </ElAlert>

    <ElAlert
      v-else-if="data && data.enableTenant === false && !items.length"
      type="info"
      :closable="false"
      show-icon
      :title="$t('page.tenants.disabledField')"
      :description="$t('page.tenants.disabledHint')"
    />

    <ElCard v-else shadow="never" class="tenants-card">
      <template #header>
        <div class="flex-y-center justify-between gap-12px">
          <span class="font-600">{{ $t('page.tenants.title') }}</span>
          <span v-if="items.length" class="text-12px text-[var(--el-text-color-secondary)]">
            {{ items.length }}
          </span>
        </div>
      </template>

      <ElTable v-if="items.length" :data="items" class="tenants-table">
        <ElTableColumn :label="$t('page.tenants.title')" min-width="180">
          <template #default="{ row }">
            <span class="font-500">{{ tenantLabel(row) }}</span>
            <ElTag v-if="row.isCurrent" type="success" size="small" effect="light" class="ml-6px">
              {{ $t('page.tenants.current') }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="code" :label="$t('page.tenants.code')" min-width="120" />
        <ElTableColumn :label="$t('page.tenants.role')" min-width="150">
          <template #default="{ row }">{{ row.roleNames || '-' }}</template>
        </ElTableColumn>
        <ElTableColumn :label="$t('page.tenants.status')" width="100">
          <template #default="{ row }">
            <ElTag :type="row.enable && row.tenantEnable ? 'success' : 'info'" size="small" effect="light">
              {{ row.enable && row.tenantEnable ? $t('page.tenants.enabled') : $t('page.tenants.disabled') }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn :label="$t('page.tenants.joinedAt')" min-width="170">
          <template #default="{ row }">{{ dateText(row.joinTime) }}</template>
        </ElTableColumn>
        <ElTableColumn :label="$t('common.action')" width="120" fixed="right">
          <template #default="{ row }">
            <ElButton
              v-if="!row.isCurrent && row.canSwitch"
              type="primary"
              link
              :loading="switching"
              :data-tenant-id="row.tenantId"
              @click="switchTenant(row.tenantId)"
            >
              {{ $t('page.tenants.switch') }}
            </ElButton>
            <span v-else-if="row.isCurrent" class="text-12px text-[var(--el-text-color-secondary)]">
              {{ $t('page.tenants.current') }}
            </span>
            <span v-else class="text-12px text-[var(--el-text-color-secondary)]">
              {{ $t('page.tenants.disabled') }}
            </span>
          </template>
        </ElTableColumn>
      </ElTable>
      <ElEmpty v-else :description="$t('page.tenants.empty')" :image-size="80" />

      <div v-if="data?.isSystemAdmin && data?.currentTenantId !== 0" class="tenants-console">
        <ElButton type="primary" plain :loading="switching" @click="switchTenant(0)">
          {{ $t('page.tenants.systemConsole') }}
        </ElButton>
      </div>
    </ElCard>
  </div>
</template>

<style scoped>
.tenants-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  padding: 16px;
}

.tenants-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.tenants-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.4;
}

.tenants-sub {
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.tenants-card {
  border-radius: 8px;
  min-width: 0;
}

.tenants-table {
  width: 100%;
}

.tenants-console {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
