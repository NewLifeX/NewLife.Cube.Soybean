import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addRecentMenuPath,
  highlightMenuText,
  resolveMenuByPath,
  searchMenus,
  type MenuSearchNode
} from '../src/shared/menu-search';

test('菜单搜索：searchable=false 不参与搜索，但路径解析仍可找到页头标题', () => {
  const menus = [
    {
      displayName: '系统管理',
      children: [
        { displayName: '普通页', url: '/Admin/Normal' },
        { displayName: '业务专用页', url: '/Admin/OnlyBiz', searchable: false }
      ]
    }
  ] as MenuSearchNode[];

  assert.equal(searchMenus(menus, '普通').length, 1);
  assert.equal(searchMenus(menus, '业务').length, 0);
  assert.equal(searchMenus(menus, 'OnlyBiz').length, 0);
  assert.equal(resolveMenuByPath(menus, '/Admin/OnlyBiz')?.title, '业务专用页');
});

test('菜单搜索：关键字高亮按不区分大小写拆分且不生成 HTML', () => {
  assert.deepEqual(highlightMenuText('用户管理-user', 'USER'), [
    { text: '用户管理-', match: false },
    { text: 'user', match: true }
  ]);
  assert.deepEqual(highlightMenuText('abcabc', 'abc'), [
    { text: 'abc', match: true },
    { text: 'abc', match: true }
  ]);
  assert.deepEqual(highlightMenuText('abc', ''), [{ text: 'abc', match: false }]);
  assert.deepEqual(highlightMenuText('', 'abc'), [{ text: '', match: false }]);
});

test('菜单搜索：最近使用去重、最近优先并限制条数', () => {
  assert.deepEqual(addRecentMenuPath(['/A', '/B', '/A'], '/C'), ['/C', '/A', '/B']);
  assert.deepEqual(addRecentMenuPath(['/A', '/B', '/C'], '/B', 2), ['/B', '/A']);
  assert.deepEqual(addRecentMenuPath([], '/A'), ['/A']);
});
