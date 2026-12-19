/**
 * 「控制器/动作」补充路由的单元测试（SPA-63r）。
 *
 * 动态路由只由菜单树生成，而租户列表的「成员」列是普通链接
 * （`/Admin/TenantUser/Manage?tenantId={Id}`），菜单树里没有 TenantUser。
 * 不显式注册的话，守卫判定路径不存在，点击后落到 not-found。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createExtraRoutes,
  extraRouteName,
  isExtraRoutePath,
  isTenantMemberPath,
  normalizeExtraPath
} from '../src/shared/extra-routes';

/** 守卫判断「路由是否存在」用的路径集合：顶层与子级都算 */
function registeredPaths(routes: Array<{ path: string; children?: Array<{ path: string }> }>) {
  const paths = new Set<string>();
  for (const route of routes) {
    paths.add(route.path);
    for (const child of route.children ?? []) paths.add(child.path);
  }
  return paths;
}

test('SPA-63r 租户列表「成员」链接指向的控制器/动作路径可命中补充路由', () => {
  const link = '/Admin/TenantUser/Manage?tenantId=1';
  assert.equal(normalizeExtraPath(link), '/admin/tenantuser/manage');
  assert.equal(isExtraRoutePath(link), true);
  assert.equal(isTenantMemberPath('/admin/tenantuser/manage'), true);
  assert.equal(isTenantMemberPath('/admin/tenantuser/members'), true);
  // 普通菜单路径与未登记路径不误判
  assert.equal(isTenantMemberPath('/admin/tenant'), false);
  assert.equal(isExtraRoutePath('/Admin/Ghost'), false);
  assert.equal(isExtraRoutePath(''), false);
});

test('SPA-63r 补充路由进入守卫的路径集合（不再落到 not-found）', () => {
  // 模拟菜单树只生成了 /Admin/Tenant，成员管理不在菜单里
  const menuRoutes = [
    { path: '/workbench' },
    { path: '/Admin', children: [{ path: '/Admin/Tenant' }, { path: '/Admin/Log' }] }
  ];
  const extra = createExtraRoutes(registeredPaths(menuRoutes));
  const paths = registeredPaths([...menuRoutes, ...extra]);

  assert.equal(paths.has('/Admin/Tenant'), true, '菜单元数据路由照常注册');
  assert.equal(paths.has('/Admin/TenantUser/Manage'), true, '成员管理入口已注册');
  assert.equal(paths.has('/Admin/TenantUser/Members'), true, '成员管理直达入口已注册');
  assert.equal(paths.has('/Admin/TenantUser/None'), false, '未登记的控制器/动作路径仍不存在');

  const manage = extra.find(route => route.path === '/Admin/TenantUser/Manage');
  assert.ok(manage, '生成成员管理路由');
  assert.equal(manage?.name, extraRouteName('/Admin/TenantUser/Manage'));
  assert.equal(String(manage?.name).includes('_'), false, '单级补充路由名不能带下划线（elegant-router 的层级分隔符）');
  assert.equal(manage?.meta?.hideInMenu, true, '不是菜单项，不进侧栏');
});

test('SPA-63r 补充路由不与已有路径重复注册', () => {
  const routes = createExtraRoutes(['/admin/tenantuser/manage']);
  assert.equal(
    routes.some(route => route.path === '/Admin/TenantUser/Manage'),
    false
  );
  assert.equal(
    routes.some(route => route.path === '/Admin/TenantUser/Members'),
    true
  );
});

test('补充路由名唯一且为合法路由名', () => {
  const names = createExtraRoutes().map(route => route.name);
  assert.equal(new Set(names).size, names.length, '路由名不重复');
  for (const name of names) assert.match(String(name), /^[\w-]+$/);
});
