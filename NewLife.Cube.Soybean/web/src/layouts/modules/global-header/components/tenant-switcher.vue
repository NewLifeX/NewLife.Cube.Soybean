<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElLoading } from 'element-plus';
import type { TenantItem } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { $t } from '@/locales';

defineOptions({ name: 'TenantSwitcher' });

const authStore = useAuthStore();
const switching = ref(false);

/** 可切换租户：当前在某个租户内时，所有用户都可返回“系统管理”（tenantId=0） */
const tenants = computed<TenantItem[]>(() => {
  const list = Array.isArray(authStore.cubeInfo.tenants) ? [...authStore.cubeInfo.tenants] : [];
  const current = Number(authStore.cubeInfo.tenantId ?? 0) || 0;
  if (current !== 0 && !list.some(item => item.id === 0)) {
    list.unshift({ id: 0, code: 'system', name: $t('page.shell.tenantSystem') });
  }
  return list;
});

const visible = computed(() => authStore.cubeInfo.enableTenant === true && tenants.value.length > 0);

const currentId = computed(() => Number(authStore.cubeInfo.tenantId ?? 0) || 0);

function tenantLabel(item: TenantItem) {
  return item.name || item.code || String(item.id);
}

const currentLabel = computed(() => {
  const current = tenants.value.find(item => item.id === currentId.value);
  if (current) return tenantLabel(current);
  return authStore.cubeInfo.tenantName || authStore.cubeInfo.tenantCode || $t('page.shell.tenantSystem');
});

/** 切换租户：成功后整页刷新（菜单、权限、页面数据全部重建），失败保持原租户 */
async function handleSwitch(id: number) {
  if (id === currentId.value || switching.value) return;

  switching.value = true;
  const loading = ElLoading.service({ fullscreen: true, text: $t('page.shell.tenantSwitchHint') });
  try {
    await cubeApi.user.switchTenant(id);
    ElMessage.success($t('page.shell.tenantSwitched'));
    window.location.assign(import.meta.env.BASE_URL || '/');
  } catch {
    ElMessage.error($t('page.shell.tenantSwitchFailed'));
  } finally {
    loading.close();
    switching.value = false;
  }
}
</script>

<template>
  <ElDropdown v-if="visible" trigger="click" @command="handleSwitch">
    <ElButton text class="tenant-switcher" :loading="switching" :aria-label="$t('page.shell.tenant')">
      <SvgIcon icon="mdi:office-building-outline" class="mr-4px text-icon" />
      <span class="max-w-120px truncate">{{ currentLabel }}</span>
      <SvgIcon icon="mdi:chevron-down" class="ml-2px text-icon" />
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem disabled>
          <span class="text-12px">{{ $t('page.shell.tenantSwitchHint') }}</span>
        </ElDropdownItem>
        <ElDropdownItem
          v-for="item in tenants"
          :key="item.id"
          :command="item.id"
          :disabled="item.id === currentId"
        >
          <div class="flex-y-center justify-between gap-12px">
            <span>{{ tenantLabel(item) }}</span>
            <ElTag v-if="item.id === currentId" size="small" type="success" effect="plain">
              {{ $t('page.shell.tenant') }}
            </ElTag>
          </div>
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<style scoped>
.tenant-switcher {
  padding: 4px 6px;
}
</style>
