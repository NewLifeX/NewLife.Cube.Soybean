<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { PageMeta, UserInfo } from '@newlifex/cube';
import { hasPermissionAction, parsePermissionString } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { relationQuery, resolveUserCard, USER_CARD_TITLES } from '@/shared/user-card';
import { parseUserId } from '@/shared/user-nav';
import { useAuthStore } from '@/store/modules/auth';
import { formatCell } from '@/views/dynamic/shared';
import EntityList from '@/views/dynamic/components/entity-list.vue';
import { $t } from '@/locales';

defineOptions({ name: 'UserDetailPage' });

interface Props {
  /** 用户编号（路由参数） */
  id?: string;
}

const props = defineProps<Props>();

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

/** 用户编号：路由参数优先，其次 userId / Id / id 查询参数；仅接受正整数 */
const normalizedUserId = computed(() => {
  const fromRoute = parseUserId(props.id ?? route.params.id);
  if (fromRoute) return fromRoute;
  return parseUserId(route.query.userId) || parseUserId(route.query.Id) || parseUserId(route.query.id);
});
const userId = computed(() => (normalizedUserId.value ? String(normalizedUserId.value) : ''));
const loading = ref(false);
const error = ref('');
const meta = ref<PageMeta | null>(null);
const detail = ref<Record<string, unknown>>({});
const activeTab = ref('basic');
const counts = ref<Record<string, number>>({});

const userCard = computed(() => resolveUserCard(meta.value?.ui));

const title = computed(() =>
  String(
    getFieldValue(detail.value, userCard.value.titleField || 'DisplayName') ??
      getFieldValue(detail.value, 'Name') ??
      userId.value
  )
);

const subtitle = computed(() => String(getFieldValue(detail.value, userCard.value.subtitleField || 'Name') ?? ''));

const avatar = computed(() => {
  const text = String(getFieldValue(detail.value, userCard.value.avatarField || 'Avatar') ?? '').trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text) || text.startsWith('/') || text.startsWith('data:')) return text;
  return `/Cube/Avatar?id=${encodeURIComponent(userId.value)}`;
});

const roleText = computed(() =>
  String(getFieldValue(detail.value, 'RoleNames') ?? getFieldValue(detail.value, 'RoleName') ?? '')
);

const roles = computed(() =>
  roleText.value
    .split(/[,，、/]/)
    .map(item => item.trim())
    .filter(Boolean)
);

const department = computed(() => String(getFieldValue(detail.value, 'DepartmentName') ?? ''));

const isSelf = computed(() => String(authStore.cubeInfo.id ?? '') === userId.value);

/** 用户角色分配：主角色 + 角色组（H-03） */
const roleDialogVisible = ref(false);
const roleLoading = ref(false);
const roleSaving = ref(false);
const roleOptions = ref<Array<{ id: number; name: string; enable: boolean }>>([]);
const primaryRoleId = ref<number | null>(null);
const groupRoleIds = ref<number[]>([]);

/** 是否有用户修改权限：优先按菜单权限位判定，无法判定时按系统管理员 */
const canAssignRole = computed(() => {
  const setting = meta.value?.setting;
  const allowed = hasPermissionAction(
    parsePermissionString(authStore.cubeInfo.permission),
    setting?.menuId,
    setting?.requiredPermissions?.update ?? 4
  );
  return allowed ?? authStore.cubeInfo.isSystemAdmin === true;
});

function splitRoleIds(value: unknown): number[] {
  if (Array.isArray(value)) return value.map(Number).filter(id => Number.isFinite(id) && id > 0);
  return String(value ?? '')
    .split(',')
    .map(item => Number(item.trim()))
    .filter(id => Number.isFinite(id) && id > 0);
}

async function loadRoles() {
  roleLoading.value = true;
  try {
    const res = await cubeApi.page.getList<Record<string, unknown>>('/Admin/Role', {
      pageIndex: 1,
      pageSize: 1000
    });
    const rows = getFieldValue(res, 'data');
    roleOptions.value = (Array.isArray(rows) ? rows : [])
      .map(row => ({
        id: Number(getFieldValue(row, 'id') ?? 0),
        name: String(getFieldValue(row, 'name') ?? ''),
        enable: getFieldValue(row, 'enable') !== false
      }))
      .filter(item => item.id > 0);
  } catch {
    roleOptions.value = [];
  } finally {
    roleLoading.value = false;
  }
}

async function openRoleDialog() {
  primaryRoleId.value = Number(getFieldValue(detail.value, 'RoleId') ?? 0) || null;
  groupRoleIds.value = splitRoleIds(getFieldValue(detail.value, 'RoleIds'));
  roleDialogVisible.value = true;
  if (!roleOptions.value.length) await loadRoles();
}

async function saveRoles() {
  roleSaving.value = true;
  try {
    await cubeApi.page.update(
      '/Admin/User',
      {
        roleId: primaryRoleId.value ?? 0,
        roleIds: groupRoleIds.value.join(',')
      },
      userId.value
    );
    ElMessage.success($t('common.modifySuccess'));
    roleDialogVisible.value = false;
    await load();
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  } finally {
    roleSaving.value = false;
  }
}

/** 基本信息：按 detail 字段渲染，隐藏头像与空值 */
const basicItems = computed(() => {
  const items: Array<{ label: string; value: string }> = [];
  for (const field of meta.value?.detail ?? []) {
    if ((field.name || '').toLowerCase() === 'avatar') continue;
    const raw = getFieldValue(detail.value, field.name);
    if (raw === null || raw === undefined || raw === '') continue;
    if (/^ex\d+$/i.test(field.name) && Number(raw) === 0) continue;
    if (/^age$/i.test(field.name) && Number(raw) === 0) continue;
    if (/^birthday$/i.test(field.name) && String(raw).startsWith('0001-')) continue;
    items.push({
      label: field.displayName || field.header || field.name,
      value: formatCell(field, { [field.name]: raw })
    });
  }
  return items;
});

const relationTabs = computed(() => userCard.value.relations.filter(relation => relation.key !== 'basic'));

function relationTitle(key: string, title?: string) {
  const localeKey = USER_CARD_TITLES[key];
  return localeKey ? $t(localeKey as App.I18n.I18nKey) : title || key;
}

function relationIcon(key: string) {
  switch (key) {
    case 'binds':
      return 'mdi:link-variant';
    case 'tokens':
      return 'mdi:key-outline';
    case 'sessions':
      return 'mdi:laptop';
    case 'logs':
      return 'mdi:file-document-outline';
    case 'oauth':
      return 'mdi:history';
    case 'notices':
      return 'mdi:bell-outline';
    default:
      return 'mdi:account-outline';
  }
}

function goBack() {
  const from = String(route.query.from || '');
  if (from.startsWith('/Admin/User') && !/^\/Admin\/User\/Detail(\/|$)/i.test(from)) {
    router.push(from);
    return;
  }
  router.push('/Admin/User');
}

function changeTab(name: string | number) {
  const key = String(name);
  activeTab.value = key;
  router.replace({ path: route.path, query: key === 'basic' ? {} : { ...route.query, tab: key } });
}

async function load() {
  if (!userId.value) {
    error.value = 'notfound';
    loading.value = false;
    meta.value = null;
    detail.value = {};
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const [metaRes, detailRes] = await Promise.all([
      cubeApi.page.getPage('/Admin/User'),
      cubeApi.page.getDetail<Record<string, unknown>>('/Admin/User', userId.value)
    ]);
    meta.value = (getFieldValue(metaRes, 'data') ?? null) as PageMeta | null;
    detail.value =
      (getFieldValue(detailRes, 'data') ?? detailRes) as unknown as Record<string, unknown>;

    const tab = String(route.query.tab || 'basic');
    activeTab.value = tab;
  } catch (e) {
    const status =
      (e as { response?: { status?: number }; status?: number })?.response?.status ??
      (e as { status?: number })?.status;
    error.value = status === 404 ? 'notfound' : 'failed';
  } finally {
    loading.value = false;
  }
}

function onRelationLoaded(key: string, total: number) {
  counts.value = { ...counts.value, [key]: total };
}

watch(
  () => route.query.tab,
  value => {
    activeTab.value = String(value || 'basic');
  }
);

watch(
  normalizedUserId,
  () => {
    counts.value = {};
    meta.value = null;
    detail.value = {};
    activeTab.value = String(route.query.tab || 'basic');
    void load();
  },
  { immediate: true }
);
</script>

<template>
  <div v-loading="loading" class="user-detail">
    <ElResult v-if="error" :icon="error === 'notfound' ? 'warning' : 'error'" :title="error === 'notfound' ? $t('page.userDetail.notFound') : $t('page.userDetail.loadFailed')">
      <template #extra>
        <ElButton @click="goBack">{{ $t('page.userDetail.back') }}</ElButton>
        <ElButton v-if="error !== 'notfound'" type="primary" @click="load">{{ $t('page.list.retry') }}</ElButton>
      </template>
    </ElResult>

    <template v-else>
      <ElCard shadow="never" class="user-detail__summary">
        <div class="user-detail__header">
          <ElButton text @click="goBack">
            <SvgIcon icon="mdi:arrow-left" class="mr-4px" />
            {{ $t('page.userDetail.back') }}
          </ElButton>
          <div class="flex-1" />
          <ElButton v-if="canAssignRole" @click="openRoleDialog">
            <SvgIcon icon="mdi:account-cog-outline" class="mr-4px" />
            {{ $t('page.auth.accountRole') }}
          </ElButton>
          <ElButton v-if="isSelf" @click="router.push('/profile')">{{ $t('page.userDetail.profile') }}</ElButton>
          <ElButton v-if="isSelf" @click="router.push('/profile/security')">{{ $t('page.userDetail.security') }}</ElButton>
        </div>

        <div class="user-detail__body">
          <ElAvatar :size="80" :src="avatar || undefined">
            <SvgIcon v-if="!avatar" icon="mdi:account" class="text-40px" />
          </ElAvatar>
          <div class="min-w-0 flex-1">
            <h2 class="truncate text-22px font-600">{{ title }}</h2>
            <p v-if="subtitle && subtitle !== title" class="pt-2px text-13px text-[var(--el-text-color-secondary)]">
              {{ subtitle }}
            </p>
            <div class="flex flex-wrap items-center gap-8px pt-8px">
              <ElTag v-if="getFieldValue(detail, 'Enable') !== false" type="success" size="small">{{ $t('common.enabled') }}</ElTag>
              <ElTag v-else type="info" size="small">{{ $t('common.disabled') }}</ElTag>
              <ElTag v-if="getFieldValue(detail, 'Online')" type="success" size="small">{{ $t('page.auth.online') }}</ElTag>
              <ElTag v-for="role in roles" :key="role" type="primary" effect="plain" size="small">{{ role }}</ElTag>
              <ElTag v-if="department" type="info" effect="plain" size="small">{{ department }}</ElTag>
            </div>
          </div>
        </div>

        <div class="user-detail__stats">
          <div class="user-detail__stat">
            <span class="user-detail__stat-label">{{ $t('page.auth.loginCount') }}</span>
            <span class="user-detail__stat-value">{{ getFieldValue(detail, 'Logins') ?? '-' }}</span>
          </div>
          <div class="user-detail__stat">
            <span class="user-detail__stat-label">{{ $t('page.auth.lastLogin') }}</span>
            <span class="user-detail__stat-value">{{ formatCell({ name: 'LastLogin', typeName: 'DateTime' }, detail) || '-' }}</span>
          </div>
          <div class="user-detail__stat">
            <span class="user-detail__stat-label">{{ $t('page.auth.registerTime') }}</span>
            <span class="user-detail__stat-value">{{ formatCell({ name: 'RegisterTime', typeName: 'DateTime' }, detail) || '-' }}</span>
          </div>
        </div>
      </ElCard>

      <ElCard shadow="never" class="user-detail__tabs">
        <ElTabs :model-value="activeTab" @tab-change="changeTab">
          <ElTabPane name="basic">
            <template #label>
              <span class="flex-y-center gap-4px">
                <SvgIcon icon="mdi:account-outline" />
                {{ $t('page.userDetail.basicInfo') }}
              </span>
            </template>
            <ElDescriptions :column="2" border>
              <ElDescriptionsItem v-for="item in basicItems" :key="item.label" :label="item.label">
                {{ item.value }}
              </ElDescriptionsItem>
            </ElDescriptions>
            <ElEmpty v-if="!basicItems.length" :description="$t('common.noData')" />
          </ElTabPane>

          <ElTabPane v-for="relation in relationTabs" :key="relation.key" :name="relation.key">
            <template #label>
              <span class="flex-y-center gap-4px">
                <SvgIcon :icon="relationIcon(relation.key)" />
                {{ relationTitle(relation.key, relation.title) }}
                <ElTag v-if="counts[relation.key] !== undefined" size="small" round>{{ counts[relation.key] }}</ElTag>
              </span>
            </template>
            <EntityList
              :key="`${relation.key}-${userId}`"
              embedded
              :type="relation.entity"
              :base-query="relationQuery(relation, userId)"
              :default-sort="relation.sort ? { sort: relation.sort, desc: relation.desc !== false } : undefined"
              @loaded="total => onRelationLoaded(relation.key, total)"
            />
          </ElTabPane>
        </ElTabs>
      </ElCard>
    </template>

    <ElDialog v-model="roleDialogVisible" :title="$t('page.auth.accountRole')" width="480px">
      <ElForm v-loading="roleLoading" label-width="100px">
        <ElFormItem :label="$t('page.auth.accountRole')">
          <ElSelect v-model="primaryRoleId" clearable filterable class="w-full">
            <ElOption
              v-for="role in roleOptions"
              :key="role.id"
              :label="role.name + (role.enable ? '' : '（停用）')"
              :value="role.id"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem :label="$t('page.auth.roleGroup')">
          <ElSelect v-model="groupRoleIds" multiple collapse-tags filterable class="w-full">
            <ElOption v-for="role in roleOptions" :key="role.id" :label="role.name" :value="role.id" />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="roleDialogVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="primary" :loading="roleSaving" @click="saveRoles">{{ $t('page.auth.save') }}</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.user-detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  min-height: 100%;
}

.user-detail :deep(.el-card) {
  border-radius: 8px;
}

.user-detail__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.user-detail__body {
  display: flex;
  align-items: center;
  gap: 20px;
}

.user-detail__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.user-detail__stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.user-detail__stat-label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.user-detail__stat-value {
  font-size: 16px;
  font-weight: 600;
}

.user-detail__tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}

.user-detail__tabs :deep(.entity-list) {
  border: none;
  box-shadow: none;
}

.user-detail__tabs :deep(.entity-list__panel) {
  box-shadow: none;
}
</style>
