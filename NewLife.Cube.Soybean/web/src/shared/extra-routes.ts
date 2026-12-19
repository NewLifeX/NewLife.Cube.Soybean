/**
 * 菜单树之外的补充路由（SPA-63r）。
 *
 * 动态路由默认只由菜单树生成，但后端会在**单元格链接**里给出「控制器/动作」型地址：
 * 例如租户列表的 `Members` 列表头 `url=/Admin/TenantUser/Manage?tenantId={Id}`，
 * 而菜单树里只有 `/Admin/Tenant`。点进去的地址没有注册，守卫判定为不存在后落到 not-found。
 *
 * 这里维护这类地址的白名单并生成补充路由；它们是「可达入口」而不是菜单项，
 * 因此 `hideInMenu`，也不参与侧栏渲染。
 *
 * 纯函数，便于单元测试。
 */
import type { ElegantConstRoute } from '@elegant-router/types';

/** 补充路由定义 */
export interface ExtraRouteDef {
  /** 路由路径（大小写不敏感匹配） */
  path: string;
  /** 页面标题 */
  title: string;
  /** 图标 */
  icon: string;
  /** 排序（排在内置页之后） */
  order: number;
}

/** 供应商后台补充路由：菜单树里没有、但由列表单元格链接直达的页面 */
export const EXTRA_ROUTES: readonly ExtraRouteDef[] = [
  {
    // 租户列表「成员」列：/Admin/TenantUser/Manage?tenantId={Id}
    path: '/Admin/TenantUser/Manage',
    title: 'Member',
    icon: 'ep:user',
    order: 90
  },
  {
    // 同一页面的显式入口（菜单/书签直达）
    path: '/Admin/TenantUser/Members',
    title: 'Member',
    icon: 'ep:user',
    order: 91
  }
];

/** 规范化路径：去查询串/哈希、补前导斜杠、去尾斜杠、忽略大小写 */
export function normalizeExtraPath(value: string | undefined | null): string {
  const text = String(value ?? '').trim();
  if (!text) return '';

  let path = text.split(/[?#]/)[0].trim();
  if (!path) return '';
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path.toLowerCase();
}

/** 路径是否命中补充路由 */
export function isExtraRoutePath(path: string | undefined | null): boolean {
  const target = normalizeExtraPath(path);
  return Boolean(target) && EXTRA_ROUTES.some(route => normalizeExtraPath(route.path) === target);
}

/** 是否为租户成员管理页（SPA-63r 的页面分派用） */
export function isTenantMemberPath(path: string | undefined | null): boolean {
  return isExtraRoutePath(path);
}

/**
 * 路由名：/Admin/TenantUser/Manage → ExtraAdminTenantUserManage。
 *
 * elegant-router 把下划线 `_` 当作嵌套路由的层级分隔符（单级路由名不能带下划线），
 * 否则 `layout.base$view.dynamic` 会被整体当作布局名而找不到布局。
 */
export function extraRouteName(path: string): string {
  const name = normalizeExtraPath(path)
    .split('/')
    .filter(Boolean)
    .map(segment => segment.replace(/[^\w-]/g, ''))
    .map(segment => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join('');
  return `Extra${name}`;
}

/**
 * 生成补充路由（顶层布局 + 动态页视图）。
 *
 * 已存在的同路径路由会被跳过，避免与菜单生成的路由重复注册。
 *
 * @param existingPaths 已注册的路径（不区分大小写）
 * @returns 需要补充注册的路由
 */
export function createExtraRoutes(existingPaths: Iterable<string> = []): ElegantConstRoute[] {
  const taken = new Set([...existingPaths].map(path => normalizeExtraPath(path)));

  return EXTRA_ROUTES.filter(route => !taken.has(normalizeExtraPath(route.path))).map(
    route =>
      ({
        name: extraRouteName(route.path),
        path: route.path,
        component: 'layout.base$view.dynamic',
        props: { menuPath: route.path },
        meta: {
          title: route.title,
          icon: route.icon,
          order: route.order,
          // 不是菜单项：入口来自列表单元格链接或书签
          hideInMenu: true
        }
      }) as ElegantConstRoute
  );
}
