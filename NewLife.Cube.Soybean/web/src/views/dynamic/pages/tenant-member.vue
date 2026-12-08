<script setup lang="ts">
/**
 * 租户成员管理（对齐 SPA-63r，基准 `NewLife.Cube.Vue/web/apps/cube-admin/src/views/admin/tenantuser/manage/index.vue`）
 *
 * 入口来自租户列表行的「成员」列（后端 `ListFields` 下发 `/Admin/TenantUser/Manage?tenantId={Id}`）。
 * 另外提供 `/Admin/TenantUser/Members` 作为菜单/直达地址。
 *
 * 能力：成员列表、按用户模糊搜索后加入（提交用户编号）、启用停用、移除；
 * 保护租户管理员（后端同样兜底校验），按钮先藏起来避免误操作。
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';
import PageHeader from '../components/page-header.vue';
import UserSearchSelect from '../components/user-search-select.vue';

defineOptions({ name: 'TenantMemberPage' });

interface MemberRow {
  /** 租户关系编号（停用/移除依据） */
  id: number;
  /** 成员用户编号 */
  userId: number;
  /** 成员用户名 */
  userName: string;
  /** 已分配角色（显示名） */
  roleNames: string;
  /** 是否启用 */
  enable: boolean;
  /** 加入时间 */
  joinedAt: string;
}

interface RoleOption {
  id: number;
  name: string;
}

const route = useRoute();
const router = useRouter();

/** 租户编号：URL `tenantId` 优先，缺省为 0 时提示从租户页进入 */
const tenantId = computed(() => {
  const value = Number(route.query.tenantId ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
});

const tenantName = ref('');
const managerId = ref(0);
const members = ref<MemberRow[]>([]);
const roles = ref<RoleOption[]>([]);
const loading = ref(false);
const acting = ref(false);

/** 新增成员：用户编号（远程模糊搜索）与租户角色 */
const userId = ref<number | undefined>(undefined);
const roleIds = ref<number[]>([]);

const textOf = (value: unknown) => (value === null || value === undefined ? '' : String(value));
const numberOr = (value: unknown, fallback = 0) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};
const boolOf = (value: unknown) => value === true || value === 1 || value === '1' || value === 'true';

/** 拆掉 axios 响应与 `{ code, message, data }` 信封 */
function unwrap(payload: unknown): unknown {
  let value = payload;
  for (let i = 0; i < 3; i += 1) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) break;
    const next = (value as { data?: unknown }).data;
    if (next === undefined || next === null) break;
    value = next;
  }
  return value;
}

/** 列表行：`{ list, total }` 或直接数组 */
function rowsOf(payload: unknown): Record<string, unknown>[] {
  const value = unwrap(payload);
  if (Array.isArray(value)) return value as Record<string, unknown>[];
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  const list = record.list ?? record.dataTable ?? record.rows ?? record.items;
  return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
}

function totalOf(payload: unknown): number | undefined {
  const value = unwrap(payload);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const total = record.total ?? record.totalCount ?? record.count;
  const num = Number(total);
  return Number.isFinite(num) ? num : undefined;
}

function recordOf(payload: unknown): Record<string, unknown> {
  const value = unwrap(payload);
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toMemberRow(row: Record<string, unknown>): MemberRow {
  return {
    id: numberOr(getFieldValue(row, 'id')),
    userId: numberOr(getFieldValue(row, 'userId')),
    userName: textOf(
      getFieldValue(row, 'userName') ??
        getFieldValue(row, 'nickName') ??
        getFieldValue(row, 'displayName') ??
        getFieldValue(row, 'name')
    ),
    roleNames: textOf(getFieldValue(row, 'roleNames') ?? getFieldValue(row, 'roleName') ?? ''),
    enable: boolOf(getFieldValue(row, 'enable')),
    joinedAt: textOf(getFieldValue(row, 'joinedAt') ?? getFieldValue(row, 'createTime') ?? '')
  };
}

/** 管理员 / 自己：不可停用、不可移除 */
function guardOf(row: MemberRow): 'admin' | 'self' | null {
  if (row.userId > 0 && row.userId === managerId.value) return 'admin';
  return null;
}

/** 按页拉完当前租户的成员，接口分页时不能只取第一页 */
async function loadAllMembers(id: number): Promise<Record<string, unknown>[]> {
  const pageSize = 200;
  const rows: Record<string, unknown>[] = [];
  let pageIndex = 1;

  // 顺序分页：每页依赖上一页结果判断是否到底，不能并发
  // eslint-disable-next-line no-await-in-loop
  while (pageIndex <= 50) {
    // eslint-disable-next-line no-await-in-loop
    const res = await cubeApi.client.get<Record<string, unknown>>('/Admin/TenantUser', {
      params: { tenantId: id, pageIndex, pageSize }
    });
    const chunk = rowsOf(res);
    rows.push(...chunk);
    const total = totalOf(res);
    if (chunk.length < pageSize || (total !== undefined && rows.length >= total)) break;
    pageIndex += 1;
  }

  return rows;
}

async function load() {
  const id = tenantId.value;
  if (id <= 0) {
    members.value = [];
    tenantName.value = '';
    managerId.value = 0;
    return;
  }

  loading.value = true;
  try {
    const [tenantRes, roleRes, memberRows] = await Promise.all([
      cubeApi.client.get<Record<string, unknown>>(`/Admin/Tenant/${id}`),
      cubeApi.client.get<Record<string, unknown>>('/Admin/Role', { params: { pageSize: 200 } }),
      loadAllMembers(id)
    ]);

    const tenant = recordOf(tenantRes);
    tenantName.value = textOf(getFieldValue(tenant, 'name'));
    managerId.value = numberOr(getFieldValue(tenant, 'managerId'));

    // 租户可用角色：租户自身声明的 roleIds 有值时只保留这些
    const declared = getFieldValue(tenant, 'roleIds');
    const allow = Array.isArray(declared)
      ? declared.map(value => numberOr(value)).filter(value => value > 0)
      : textOf(declared)
          .split(',')
          .map(value => numberOr(value.trim()))
          .filter(value => value > 0);

    roles.value = rowsOf(roleRes)
      .map(row => ({ id: numberOr(getFieldValue(row, 'id')), name: textOf(getFieldValue(row, 'name')) }))
      .filter(role => role.id > 0 && (!allow.length || allow.includes(role.id)));

    members.value = memberRows.map(toMemberRow);
  } catch {
    members.value = [];
    ElMessage.error($t('common.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function addMember() {
  if (!userId.value) {
    ElMessage.warning($t('tenantMember.needUser'));
    return;
  }
  acting.value = true;
  try {
    await cubeApi.client.post('/Admin/TenantUser/AddMember', null, {
      params: { tenantId: tenantId.value, userId: userId.value, roleIds: roleIds.value.join(',') }
    });
    ElMessage.success($t('tenantMember.addSuccess'));
    userId.value = undefined;
    roleIds.value = [];
    await load();
  } catch {
    // 请求层已统一提示
  } finally {
    acting.value = false;
  }
}

async function toggleMember(row: MemberRow) {
  if (!row.id) {
    ElMessage.error($t('common.operationFailed'));
    return;
  }
  if (guardOf(row) === 'admin' && row.enable) return;

  acting.value = true;
  try {
    await cubeApi.client.post('/Admin/TenantUser/ToggleMember', null, { params: { id: row.id, enable: !row.enable } });
    await load();
  } catch {
    // 请求层已统一提示
  } finally {
    acting.value = false;
  }
}

async function removeMember(row: MemberRow) {
  if (!row.id || guardOf(row)) {
    ElMessage.error($t('common.operationFailed'));
    return;
  }

  try {
    await ElMessageBox.confirm($t('tenantMember.removeConfirm'), $t('tenantMember.remove'), { type: 'warning' });
  } catch {
    return;
  }

  acting.value = true;
  try {
    await cubeApi.client.post('/Admin/TenantUser/RemoveMember', null, { params: { id: row.id } });
    ElMessage.success($t('tenantMember.removeSuccess'));
    await load();
  } catch {
    // 请求层已统一提示
  } finally {
    acting.value = false;
  }
}

/** 回到租户列表或租户关系标准列表 */
function backToTenants() {
  router.push('/Admin/Tenant');
}

function openStandardList() {
  router.push({ path: '/Admin/TenantUser', query: { tenantId: String(tenantId.value) } });
}

watch(tenantId, () => {
  userId.value = undefined;
  roleIds.value = [];
  load().catch(() => undefined);
});

onMounted(load);
</script>

<template>
  <div class="tenant-member">
    <PageHeader
      :title="$t('tenantMember.title', { name: tenantName || (tenantId ? `#${tenantId}` : '') })"
      :subtitle="$t('tenantMember.subtitle')"
    >
      <template #extra>
        <ElButton @click="backToTenants">{{ $t('tenantMember.backTenants') }}</ElButton>
        <ElButton @click="openStandardList">{{ $t('tenantMember.standardList') }}</ElButton>
        <ElButton type="primary" :loading="loading" @click="load">{{ $t('common.refresh') }}</ElButton>
      </template>
    </PageHeader>

    <ElResult
      v-if="!tenantId"
      icon="info"
      :title="$t('tenantMember.noTenantTitle')"
      :sub-title="$t('tenantMember.noTenantDesc')"
    >
      <template #extra>
        <ElButton type="primary" @click="backToTenants">{{ $t('tenantMember.backTenants') }}</ElButton>
      </template>
    </ElResult>

    <template v-else>
      <!-- 加入成员：按用户模糊搜索（提交用户编号）+ 租户角色 -->
      <ElCard shadow="never" class="tenant-member__add">
        <div class="tenant-member__add-row">
          <UserSearchSelect
            v-model="userId"
            class="tenant-member__user"
            :placeholder="$t('tenantMember.userPlaceholder')"
          />
          <ElSelect
            v-model="roleIds"
            class="tenant-member__roles"
            multiple
            collapse-tags
            collapse-tags-tooltip
            clearable
            :placeholder="$t('tenantMember.rolesPlaceholder')"
          >
            <ElOption v-for="role in roles" :key="role.id" :label="role.name" :value="role.id" />
          </ElSelect>
          <ElButton type="primary" :loading="acting" @click="addMember">{{ $t('tenantMember.add') }}</ElButton>
        </div>
      </ElCard>

      <ElCard shadow="never">
        <ElTable v-loading="loading" :data="members" border stripe>
          <ElTableColumn prop="userName" :label="$t('tenantMember.user')" min-width="180" show-overflow-tooltip />
          <ElTableColumn prop="roleNames" :label="$t('tenantMember.roles')" min-width="200" show-overflow-tooltip />
          <ElTableColumn :label="$t('tenantMember.status')" width="110" align="center">
            <template #default="{ row }">
              <ElTag :type="row.enable ? 'success' : 'info'" size="small">
                {{ row.enable ? $t('tenantMember.enable') : $t('tenantMember.disable') }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="joinedAt" :label="$t('tenantMember.joined')" width="180" />
          <ElTableColumn :label="$t('common.operate')" width="200" align="center" fixed="right">
            <template #default="{ row }">
              <template v-if="guardOf(row as MemberRow) === 'admin'">
                <span class="tenant-member__muted">{{ $t('tenantMember.adminProtected') }}</span>
              </template>
              <template v-else>
                <ElButton link type="primary" :disabled="acting" @click="toggleMember(row as MemberRow)">
                  {{ row.enable ? $t('tenantMember.disable') : $t('tenantMember.enable') }}
                </ElButton>
                <ElButton link type="danger" :disabled="acting" @click="removeMember(row as MemberRow)">
                  {{ $t('tenantMember.remove') }}
                </ElButton>
              </template>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty :description="$t('tenantMember.empty')" :image-size="80" />
          </template>
        </ElTable>
      </ElCard>
    </template>
  </div>
</template>

<style scoped>
.tenant-member {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tenant-member__add-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tenant-member__user,
.tenant-member__roles {
  width: 280px;
}

.tenant-member__muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 768px) {
  .tenant-member__user,
  .tenant-member__roles {
    width: 100%;
  }
}
</style>
