/**
 * 用户导航（UserNav）纯逻辑测试。
 *
 * 覆盖目标编号解析、本人账户 / 管理员 / 非管理员分支、多租户开关、激活项与链接参数。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildUserNavModel,
  parseUserId,
  resolveAccountKey,
  resolveTargetUserId,
  resolveUserRouteKey
} from '../src/shared/user-nav';

test('parseUserId 只接受安全范围内的十进制正整数', () => {
  assert.equal(parseUserId(7), 7);
  assert.equal(parseUserId('7'), 7);
  assert.equal(parseUserId(' 42 '), 42);
  assert.equal(parseUserId(['9', '10']), 9);
  for (const value of [0, -1, '0', '-5', '1.5', '1e3', '0x10', '7abc', '', null, undefined, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(parseUserId(value), 0, `parseUserId(${JSON.stringify(value)}) 应为 0`);
  }
});

test('关联列表页的普通记录 id 不会被误认为用户编号', () => {
  assert.equal(resolveTargetUserId({ path: '/Admin/Log', query: { id: '99' } }), 0);
  assert.equal(resolveTargetUserId({ path: '/Admin/Log', query: { userId: '7', id: '99' } }), 7);
  assert.equal(resolveTargetUserId({ path: '/Admin/NotificationRecord', query: { userId: '8', channel: 'InApp' } }), 8);
});

test('资料详情与编辑页支持路由参数、userId、Id 三种来源且按优先级选取', () => {
  assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail/12', query: {} }), 12);
  assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail/12', params: { id: '12' } }), 12);
  assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail', query: { Id: '13' } }), 13);
  assert.equal(resolveTargetUserId({ path: '/Admin/User/Edit', query: { id: '14' } }), 14);
  assert.equal(resolveTargetUserId({ path: '/Admin/User/Edit', query: { userId: '15', Id: '16' } }), 15);
  // 路由参数优先于查询参数
  assert.equal(
    resolveTargetUserId({ path: '/Admin/User/Detail/12', params: { id: '20' }, query: { userId: '30' } }),
    20
  );
});

test('路径识别：本人账户三条路径、用户相关路径与无关路径', () => {
  assert.equal(resolveAccountKey('/profile'), 'profile');
  assert.equal(resolveAccountKey('/profile/security?tab=1'), 'security');
  assert.equal(resolveAccountKey('/profile/tenants/'), 'tenants');
  assert.equal(resolveAccountKey('/Admin/User'), null);

  assert.equal(resolveUserRouteKey('/Admin/User/Detail'), 'basic');
  assert.equal(resolveUserRouteKey('/Admin/User/Detail/42'), 'basic');
  assert.equal(resolveUserRouteKey('/Admin/User/Edit?Id=42'), 'basic');
  assert.equal(resolveUserRouteKey('/Admin/UserConnect'), 'binds');
  assert.equal(resolveUserRouteKey('/Admin/UserToken'), 'tokens');
  assert.equal(resolveUserRouteKey('/admin/o-auth-log'), 'oauth');
  assert.equal(resolveUserRouteKey('/Admin/Log'), 'logs');
  assert.equal(resolveUserRouteKey('/Admin/NotificationRecord'), 'notices');
  assert.equal(resolveUserRouteKey('/Admin/User'), null);
  assert.equal(resolveUserRouteKey('/Admin/LogDetail'), null);
  assert.equal(resolveUserRouteKey('/workbench'), null);
});

test('本人账户导航：多租户开启三项，激活项正确且带固定路径', () => {
  const model = buildUserNavModel({ path: '/profile/security', enableTenant: true });
  assert.equal(model?.kind, 'account');
  assert.equal(model?.targetId, 0);
  assert.deepEqual(
    model?.items.map(item => [item.key, item.path, item.active]),
    [
      ['profile', '/profile', false],
      ['security', '/profile/security', true],
      ['tenants', '/profile/tenants', false]
    ]
  );
  assert.deepEqual(
    model?.items.map(item => item.labelKey),
    ['page.userNav.accountProfile', 'page.userNav.accountSecurity', 'page.userNav.accountTenants']
  );
});

test('多租户关闭时只有两项；已位于租户页时保留第三项避免消失', () => {
  const closed = buildUserNavModel({ path: '/profile', enableTenant: false });
  assert.deepEqual(closed?.items.map(item => item.key), ['profile', 'security']);

  const onTenants = buildUserNavModel({ path: '/profile/tenants', enableTenant: false });
  assert.deepEqual(onTenants?.items.map(item => item.key), ['profile', 'security', 'tenants']);
  assert.equal(onTenants?.items[2].active, true);
});

test('普通列表页不显示账户导航', () => {
  assert.equal(buildUserNavModel({ path: '/Admin/User', enableTenant: true }), null);
  assert.equal(buildUserNavModel({ path: '/workbench' }), null);
});

test('系统管理员在令牌页获得完整六项，目标编号写入链接并保留原有查询', () => {
  const model = buildUserNavModel({
    path: '/Admin/UserToken',
    query: { userId: '42', pageIndex: '2' },
    currentUserId: 1,
    isSystemAdmin: true
  });

  assert.equal(model?.kind, 'user');
  assert.equal(model?.targetId, 42);
  assert.deepEqual(model?.items.map(item => item.key), ['basic', 'binds', 'tokens', 'oauth', 'logs', 'notices']);
  assert.deepEqual(model?.items.map(item => item.path), [
    '/Admin/User/Detail/42',
    '/Admin/UserConnect',
    '/Admin/UserToken',
    '/Admin/OAuthLog',
    '/Admin/Log',
    '/Admin/NotificationRecord'
  ]);
  assert.equal(model?.items.every(item => item.active === (item.key === 'tokens')), true);
  assert.deepEqual(model?.items[0].query, {});
  assert.deepEqual(model?.items[1].query, { userId: '42' });
  assert.deepEqual(model?.items[5].query, { channel: 'InApp', userId: '42' });
});

test('资料详情与编辑页都激活“资料详情”', () => {
  const detail = buildUserNavModel({
    path: '/Admin/User/Detail/42',
    currentUserId: 1,
    isSystemAdmin: true
  });
  assert.equal(detail?.targetId, 42);
  assert.equal(detail?.items.find(item => item.active)?.key, 'basic');

  const edit = buildUserNavModel({
    path: '/Admin/User/Edit',
    query: { Id: '42' },
    currentUserId: 1,
    isSystemAdmin: true
  });
  assert.equal(edit?.targetId, 42);
  assert.equal(edit?.items.find(item => item.active)?.key, 'basic');

  const detailByQuery = buildUserNavModel({
    path: '/Admin/User/Detail',
    query: { Id: '42' },
    currentUserId: 1,
    isSystemAdmin: true
  });
  assert.equal(detailByQuery?.targetId, 42);
  assert.equal(detailByQuery?.items.find(item => item.active)?.key, 'basic');
});

test('缺少目标编号、非法编号或路径不匹配时不显示', () => {
  assert.equal(
    buildUserNavModel({ path: '/Admin/UserToken', currentUserId: 1, isSystemAdmin: true }),
    null
  );
  assert.equal(
    buildUserNavModel({ path: '/Admin/UserToken', query: { userId: 'abc' }, currentUserId: 1, isSystemAdmin: true }),
    null
  );
  assert.equal(
    buildUserNavModel({ path: '/Admin/UserToken', query: { userId: '0' }, currentUserId: 1, isSystemAdmin: true }),
    null
  );
  assert.equal(
    buildUserNavModel({ path: '/Cube/Widget', query: { userId: '2' }, currentUserId: 1, isSystemAdmin: true }),
    null
  );
});

test('非系统管理员不能通过查询参数打开他人上下文，也拿不到他人摘要', () => {
  assert.equal(
    buildUserNavModel({ path: '/Admin/UserToken', query: { userId: '2' }, currentUserId: 1 }),
    null
  );
  assert.equal(
    buildUserNavModel({
      path: '/Admin/UserToken',
      query: { userId: '2' },
      currentUserId: 1,
      isSystemAdmin: false
    }),
    null
  );
  assert.equal(
    buildUserNavModel({ path: '/Admin/Log', query: { userId: '1' }, isSystemAdmin: false }),
    null
  );
  assert.equal(
    buildUserNavModel({ path: '/Admin/User/Detail/2', currentUserId: 1, isSystemAdmin: false }),
    null
  );
});

test('非系统管理员查看本人关联页时可以使用本人上下文', () => {
  const model = buildUserNavModel({
    path: '/Admin/Log',
    query: { userId: '7' },
    currentUserId: 7,
    isSystemAdmin: false
  });
  assert.equal(model?.kind, 'user');
  assert.equal(model?.targetId, 7);
  assert.equal(model?.items.find(item => item.active)?.key, 'logs');
});

test('isSystemAdmin 必须严格为 true；字符串/缺失按非管理员处理', () => {
  const model = buildUserNavModel({
    path: '/Admin/Log',
    query: { userId: '9' },
    currentUserId: 1,
    isSystemAdmin: 'true' as unknown as boolean
  });
  assert.equal(model, null);
});
