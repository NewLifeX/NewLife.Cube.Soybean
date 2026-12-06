import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupFieldsByCategory } from '../src/shared/field-groups';
import { serializePermissionString, setMenuPermission, toggleMenuPermissionFlag } from '../src/shared/role-permission';
import { formatJsonText } from '../src/views/dynamic/shared';

test('formatJsonText: 格式化、压缩非法原样', () => {
  assert.equal(formatJsonText('{"a":1}'), '{\n  "a": 1\n}');
  assert.equal(formatJsonText('{bad'), '{bad');
});

test('groupFieldsByCategory: 未分类固定第一组，其余按首次出现顺序', () => {
  const fields = [
    { name: 'A', category: '' },
    { name: 'B', category: '登录信息' },
    { name: 'C', category: '' },
    { name: 'D', category: '扩展' },
  ];
  const groups = groupFieldsByCategory(fields, item => item.category);

  assert.deepEqual(groups.map(group => group.category), ['', '登录信息', '扩展']);
  assert.deepEqual(groups[0].fields.map(field => field.name), ['A', 'C']);
});

test('role permission: 整行授权与单点取消', () => {
  const flags = [
    { value: 1, name: '查看' },
    { value: 4, name: '修改' },
  ];
  const granted = setMenuPermission(new Map(), 7, flags, true);
  assert.equal(serializePermissionString(granted), '7#5');

  const toggled = toggleMenuPermissionFlag(granted, 7, flags, 4, false);
  assert.equal(serializePermissionString(toggled), '7#1');
});
