import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type MenuSearchNode, isMenuVisible, resolveMenuByPath } from '../src/shared/menu-search';

function menu(displayName: string, url: string, options: Partial<MenuSearchNode> = {}): MenuSearchNode {
  return { displayName, url, ...options };
}

test('menu-lookup: 精确 URL 优先于短前缀，重复 URL 可见优先', () => {
  const menus: MenuSearchNode[] = [
    menu('系统管理', '/Admin', { visible: true, remark: '系统入口' }),
    menu('隐藏用户', '/Admin/User', { visible: false, remark: '隐藏说明' }),
    menu('用户管理', '/Admin/User/', {
      visible: true,
      remark: ' 用户列表说明 '
    })
  ];

  const hit = resolveMenuByPath(menus, '/admin/user');

  assert.equal(hit?.title, '用户管理');
  assert.equal(hit?.remark, '用户列表说明');
  assert.equal(hit?.path, '/Admin/User/');
});

test('menu-lookup: 精确地址即使隐藏，也优先于可见的短前缀', () => {
  const menus: MenuSearchNode[] = [
    menu('系统管理', '/Admin', { visible: true, remark: '系统入口' }),
    menu('隐藏用户', '/Admin/User', { visible: false, remark: '隐藏说明' })
  ];

  const hit = resolveMenuByPath(menus, '/Admin/User');

  assert.equal(hit?.title, '隐藏用户');
  assert.equal(hit?.remark, '隐藏说明');
});

test('menu-lookup: 子页面按最长前缀匹配，短路径不抢占', () => {
  const menus: MenuSearchNode[] = [
    menu('系统管理', '/Admin', { visible: true }),
    menu('用户管理', '/Admin/User', { visible: true }),
    menu('用户详情', '/Admin/User/Detail', { visible: true })
  ];

  assert.equal(resolveMenuByPath(menus, '/Admin/User/Add')?.title, '用户管理');
  assert.equal(resolveMenuByPath(menus, '/Admin/User/Detail/1')?.title, '用户详情');
});

test('menu-lookup: 忽略大小写、查询串与尾斜杠；不做后缀匹配，避免跨分支误配', () => {
  const menus: MenuSearchNode[] = [
    menu('系统管理', '/Admin', { visible: true, children: [menu('用户管理', '/Admin/User', { visible: true })] }),
    menu('其他', '/Other', {
      visible: true,
      children: [menu('其他幽灵', '/Other/Admin/Ghost', { visible: true })]
    }),
    menu('孤立页', '/Misc/Orphan/Page', { visible: true })
  ];

  assert.equal(resolveMenuByPath(menus, '/APP/admin/user/'), undefined);
  assert.equal(resolveMenuByPath(menus, '/ADMIN/user/?tab=list')?.title, '用户管理');
  // /Admin/Ghost 不能命中另一分支的 /Other/Admin/Ghost（也不能兜底到分组 /Admin）
  assert.equal(resolveMenuByPath(menus, '/Admin/Ghost'), undefined);
  assert.equal(resolveMenuByPath(menus, '/Other/Admin/Ghost')?.title, '其他幽灵');
  // 目标更短的后缀方向同理
  assert.equal(resolveMenuByPath(menus, '/Page'), undefined);
  assert.equal(resolveMenuByPath(menus, '/Orphan/Page'), undefined);
});

test('menu-lookup: 同址重复菜单无论排序都取可见项，仅无可见项时才用隐藏项兜底', () => {
  const group = (children: MenuSearchNode[]): MenuSearchNode[] => [
    menu('系统管理', '/Admin', { visible: true, children })
  ];
  const hidden = menu('隐藏用户', '/Admin/User', { visible: false, remark: '隐藏说明' });
  const visible = menu('用户管理', '/Admin/User', { visible: true, remark: '可见说明' });

  // 路由/侧栏按树内首个同址项去重（既有行为，不在页头里改）；页头始终遵循清单规则：可见优先、隐藏兜底
  assert.equal(resolveMenuByPath(group([hidden, visible]), '/Admin/User')?.title, '用户管理');
  assert.equal(resolveMenuByPath(group([visible, hidden]), '/Admin/User')?.title, '用户管理');
  assert.equal(resolveMenuByPath(group([hidden]), '/Admin/User')?.title, '隐藏用户');
});

test('menu-lookup: Visible/visible 大小写字段都按侧栏同一规则读取', () => {
  const upper = (title: string, visible: boolean, remark: string) =>
    ({ DisplayName: title, Url: '/Admin/User', Visible: visible, Remark: remark }) as unknown as MenuSearchNode;

  const hiddenFirst = [upper('隐藏用户', false, '隐藏'), upper('用户管理', true, '可见')];
  const visibleFirst = [upper('用户管理', true, '可见'), upper('隐藏用户', false, '隐藏')];

  assert.equal(resolveMenuByPath(hiddenFirst, '/Admin/User')?.title, '用户管理');
  assert.equal(resolveMenuByPath(visibleFirst, '/Admin/User')?.title, '用户管理');
  assert.equal(resolveMenuByPath([upper('隐藏用户', false, '隐藏')], '/Admin/User')?.remark, '隐藏');

  assert.equal(isMenuVisible({ Visible: true }), true);
  assert.equal(isMenuVisible({ visible: true }), true);
  assert.equal(isMenuVisible({ Visible: false }), false);
  assert.equal(isMenuVisible({ visible: false }), false);
  assert.equal(isMenuVisible({}), false);
});

test('menu-lookup: 不存在、空白与无描述', () => {
  const menus: MenuSearchNode[] = [
    menu('无描述页', '/Admin/NoRemark', { visible: true, remark: '   ' }),
    menu('外部链接', 'https://example.com/page', {
      visible: true,
      remark: '外部'
    }),
    menu('脚本链接', '~/#', { visible: true, remark: '脚本' })
  ];

  assert.equal(resolveMenuByPath(menus, ''), undefined);
  assert.equal(resolveMenuByPath(menus, '   '), undefined);
  assert.equal(resolveMenuByPath(menus, '/Other/Missing'), undefined);
  assert.equal(resolveMenuByPath(menus, '/Admin/NoRemark')?.title, '无描述页');
  assert.equal(resolveMenuByPath(menus, '/Admin/NoRemark')?.remark, '');
});
test('menu-lookup: 无可见菜单时隐藏菜单兜底', () => {
  const menus: MenuSearchNode[] = [menu('隐藏用户', '/Admin/User', { visible: false, remark: '隐藏说明' })];

  const hit = resolveMenuByPath(menus, '/Admin/User');

  assert.equal(hit?.title, '隐藏用户');
  assert.equal(hit?.remark, '隐藏说明');
});
test('menu-lookup: 显示名空白时回退菜单名', () => {
  const menus: MenuSearchNode[] = [
    { name: 'Blank', displayName: '   ', url: '/Admin/Blank', visible: true },
    { name: 'Missing', url: '/Admin/Missing', visible: true },
    { name: ' ', displayName: '', url: '/Admin/Empty', visible: true }
  ];

  assert.equal(resolveMenuByPath(menus, '/Admin/Blank')?.title, 'Blank');
  assert.equal(resolveMenuByPath(menus, '/Admin/Missing')?.title, 'Missing');
  assert.equal(resolveMenuByPath(menus, '/Admin/Empty')?.title, '');
});

test('menu-lookup: 分组节点不兜底不存在的子路径，叶子页面子路由仍可兜底', () => {
  const menus: MenuSearchNode[] = [
    {
      displayName: '系统管理',
      url: '/Admin',
      visible: true,
      remark: '系统入口',
      children: [menu('用户管理', '/Admin/User', { visible: true })]
    }
  ];

  assert.equal(resolveMenuByPath(menus, '/Admin/Ghost'), undefined);
  assert.equal(resolveMenuByPath(menus, '/Admin')?.title, '系统管理');
  assert.equal(resolveMenuByPath(menus, '/Admin/User/Add')?.title, '用户管理');
});
