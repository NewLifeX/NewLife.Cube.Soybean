import type { App } from 'vue';
import {
  type RouterHistory,
  type RouteRecordRaw,
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory
} from 'vue-router';
import { createBuiltinVueRoutes } from './routes/builtin';
import { createRouterGuard } from './guard';

const { VITE_ROUTER_HISTORY_MODE = 'history', VITE_BASE_URL } = import.meta.env;

/** 布局懒加载：避免与 router/elegant/imports 形成静态循环依赖（会导致 layouts 注册表为空） */
const BaseLayout = () => import('@/layouts/base-layout/index.vue');

const historyCreatorMap: Record<Env.RouterHistoryMode, (base?: string) => RouterHistory> = {
  hash: createWebHashHistory,
  history: createWebHistory,
  memory: createMemoryHistory
};

/** 非菜单路由：账号激活、个人中心、安全中心、用户详情 */
const extraRoutes: RouteRecordRaw[] = [
  {
    name: 'activate',
    path: '/activate',
    component: () => import('@/views/_builtin/auth/activate.vue'),
    meta: { title: 'activate', constant: true, hideInMenu: true }
  },
  {
    name: 'profile',
    path: '/profile',
    component: BaseLayout,
    children: [
      {
        name: 'profile_index',
        path: '',
        component: () => import('@/views/profile/index.vue'),
        meta: { title: 'profile', i18nKey: 'route.profile', icon: 'mdi:account-outline', hideInMenu: true }
      }
    ]
  },
  {
    name: 'profile-security',
    path: '/profile/security',
    component: BaseLayout,
    children: [
      {
        name: 'profile_security',
        path: '',
        component: () => import('@/views/profile/security.vue'),
        meta: { title: 'security', i18nKey: 'route.security', icon: 'mdi:shield-account-outline', hideInMenu: true }
      }
    ]
  },
  {
    name: 'profile-tenants',
    path: '/profile/tenants',
    component: BaseLayout,
    children: [
      {
        name: 'profile_tenants',
        path: '',
        component: () => import('@/views/profile/tenants.vue'),
        meta: {
          title: 'tenants',
          i18nKey: 'route.tenants',
          icon: 'mdi:office-building-outline',
          hideInMenu: true
        }
      }
    ]
  },
  {
    name: 'notify-center',
    path: '/notify',
    component: BaseLayout,
    children: [
      {
        name: 'notify_center',
        path: '',
        component: () => import('@/views/notify/index.vue'),
        meta: { title: 'notify', i18nKey: 'page.notify.title', icon: 'mdi:bell-outline', hideInMenu: true }
      }
    ]
  },
  {
    name: 'admin-file',
    path: '/admin/file',
    component: BaseLayout,
    children: [
      {
        name: 'admin_file',
        path: '',
        component: () => import('@/views/file/index.vue'),
        meta: { title: 'fileManager', icon: 'mdi:folder-outline', hideInMenu: true }
      }
    ]
  },
  {
    name: 'admin-notification-send',
    path: '/admin/notificationsend',
    component: BaseLayout,
    children: [
      {
        name: 'admin_notification_send',
        path: '',
        component: () => import('@/views/notification-send/index.vue'),
        meta: { title: 'notificationSend', icon: 'mdi:send-outline', hideInMenu: true }
      }
    ]
  },
  {
    name: 'cube-form-page',
    path: '/:area/:controller/:action(Add|Edit|Detail|New)',
    component: BaseLayout,
    children: [
      {
        name: 'cube_form_page',
        path: '',
        component: () => import('@/views/dynamic/index.vue'),
        props: route => ({ menuPath: route.path }),
        meta: { title: 'formPage', icon: 'mdi:form-select', hideInMenu: true }
      }
    ]
  },
  {
    name: 'admin-user-detail-query',
    path: '/Admin/User/Detail',
    component: BaseLayout,
    children: [
      {
        name: 'admin_user_detail_query',
        path: '',
        component: () => import('@/views/user/detail.vue'),
        meta: {
          title: 'userDetail',
          i18nKey: 'page.userDetail.title',
          icon: 'mdi:account-details-outline',
          hideInMenu: true
        }
      }
    ]
  },
  {
    name: 'admin-user-detail',
    path: '/Admin/User/Detail/:id',
    component: BaseLayout,
    children: [
      {
        name: 'admin_user_detail',
        path: '',
        component: () => import('@/views/user/detail.vue'),
        props: true,
        meta: {
          title: 'userDetail',
          i18nKey: 'page.userDetail.title',
          icon: 'mdi:account-details-outline',
          hideInMenu: true
        }
      }
    ]
  }
];

export const router = createRouter({
  history: historyCreatorMap[VITE_ROUTER_HISTORY_MODE](VITE_BASE_URL),
  routes: [...createBuiltinVueRoutes(), ...extraRoutes]
});

/** Setup Vue Router */
export async function setupRouter(app: App) {
  app.use(router);
  createRouterGuard(router);
  await router.isReady();
}
