<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import Workbench from '../workbench/index.vue';
import FileManagerPage from '../file/index.vue';
import NotificationSendPage from '../notification-send/index.vue';
import EntityList from './components/entity-list.vue';
import SettingsPage from './settings/settings-page.vue';
import DbPage from './pages/db-page.vue';
import ServerInfoPage from './pages/server-info.vue';
import TenantMemberPage from './pages/tenant-member.vue';
import WidgetPage from './pages/widget-page.vue';
import LovPage from './pages/lov-page.vue';
import EntityFormPage from './pages/form-page.vue';
import { findSettingsEntry } from './settings/use-settings';
import { isTenantMemberPath } from '@/shared/extra-routes';
import { pickListQuery } from '@/shared/query';

defineOptions({ name: 'DynamicPage' });

interface Props {
  /** 菜单原始路径，如 /Admin/User */
  menuPath?: string;
  /** 是否为工作台页面 */
  workbench?: boolean;
}

const props = defineProps<Props>();

const route = useRoute();

const isWorkbench = computed(() => props.workbench === true || props.menuPath === '/workbench');

const currentPath = computed(() => (props.menuPath || route.path).replace(/\/+$/, ''));

/** 菜单路径 → 实体接口前缀：/admin/user → /Admin/User */
const apiType = computed(() => {
  const segments = currentPath.value
    .split('/')
    .filter(Boolean)
    .map(segment => segment.charAt(0).toUpperCase() + segment.slice(1));
  return segments.length ? `/${segments.join('/')}` : '';
});

const title = computed(() => (route.meta.title as string) || (route.meta.i18nKey as string) || '');

const normalizedPath = computed(() => currentPath.value.toLowerCase());

/** 表单动作路由：/{type}/Add|New|Edit|Detail（可带 ?id=） */
const formRoute = computed(() => {
  const match = /\/(add|new|edit|detail)$/i.exec(currentPath.value);
  if (!match) return null;
  const mode = match[1].toLowerCase() === 'edit' ? 'edit' : match[1].toLowerCase() === 'detail' ? 'view' : 'add';
  return { type: currentPath.value.slice(0, -match[0].length), mode } as const;
});

const settingsEntry = computed(() => findSettingsEntry(currentPath.value));

const isWidget = computed(() => normalizedPath.value === '/cube/widget');
const isServerInfo = computed(() => normalizedPath.value === '/admin/index/main');
const isDb = computed(() => normalizedPath.value === '/admin/db');
const isLov = computed(() => normalizedPath.value === '/admin/lov');
const isFile = computed(() => normalizedPath.value === '/admin/file');
const isNotifySend = computed(() => normalizedPath.value === '/admin/notificationsend');

/**
 * 租户成员管理（SPA-63r）：租户列表行入口为 `/Admin/TenantUser/Manage?tenantId=`，
 * 另外接受 `/Admin/TenantUser/Members` 作为菜单/直达地址。
 */
/**
 * 租户成员管理（SPA-63r）：租户列表行的「成员」列是普通链接，
 * 指向 `/Admin/TenantUser/Manage?tenantId={Id}`。菜单树里只有 `/Admin/Tenant`，
 * 所以该路径由 `cube-routes` 的控制器/动作用例补注册，这里只负责分派。
 */
const isTenantMember = computed(() => isTenantMemberPath(normalizedPath.value));

/** 深链查询参数（如 UserNav 的 ?userId= / ?channel=）作为列表初始过滤条件 */
const listQuery = computed(() => pickListQuery(route.query as Record<string, unknown>));
</script>

<template>
  <Workbench v-if="isWorkbench" />
  <WidgetPage v-else-if="isWidget" />
  <ServerInfoPage v-else-if="isServerInfo" />
  <TenantMemberPage v-else-if="isTenantMember" />
  <DbPage v-else-if="isDb" />
  <LovPage v-else-if="isLov" />
  <FileManagerPage v-else-if="isFile" />
  <NotificationSendPage v-else-if="isNotifySend" />
  <SettingsPage v-else-if="settingsEntry" :controller="settingsEntry.controller" />
  <EntityFormPage v-else-if="formRoute" :key="currentPath" :type="formRoute.type" :mode="formRoute.mode" />
  <EntityList v-else :key="apiType" :type="apiType" :title="title" :base-query="listQuery" />
</template>
