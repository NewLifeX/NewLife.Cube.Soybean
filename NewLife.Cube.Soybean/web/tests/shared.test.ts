import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataField } from '@newlifex/cube';
import { groupFieldsByCategory } from '../src/shared/field-groups';
import { serializePermissionString, setMenuPermission, toggleMenuPermissionFlag } from '../src/shared/role-permission';
import { buildFieldTogglePayload, getCellLink, isEnableField, isSwitchableBooleanField, joinBatchKeys } from '../src/views/dynamic/shared';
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

test('buildFieldTogglePayload: 只提交主键与本字段，部分更新不清空其它字段', () => {
  assert.deepEqual(buildFieldTogglePayload('Id', '12', 'Enable', false), { Id: '12', Enable: false });
  // 主键字段名冲突时以主键为准，不覆盖主键值
  assert.deepEqual(buildFieldTogglePayload('Enable', '12', 'Enable', true), { Enable: '12' });
});

test('isEnableField: 只认 Enable 列（大小写不敏感）', () => {
  assert.equal(isEnableField({ name: 'Enable' } as DataField), true);
  assert.equal(isEnableField({ name: 'enable' } as DataField), true);
  assert.equal(isEnableField({ name: 'IsActive' } as DataField), false);
});

test('isSwitchableBooleanField: 只读/无权限/非布尔/虚拟列不给开关', () => {
  const enable = { name: 'Enable', typeName: 'Boolean' } as DataField;
  assert.equal(isSwitchableBooleanField(enable, true, false), true);
  assert.equal(isSwitchableBooleanField(enable, false, false), false);
  assert.equal(isSwitchableBooleanField(enable, true, true), false);
  assert.equal(isSwitchableBooleanField({ name: 'Enable', typeName: 'String' } as DataField, true, false), false);
  assert.equal(
    isSwitchableBooleanField({ name: 'Enable', typeName: 'Boolean', virtual: true } as DataField, true, false),
    false,
  );
});

test('joinBatchKeys: 全部选中主键逗号拼接', () => {
  assert.equal(joinBatchKeys([1, 2, '3']), '1,2,3');
  assert.equal(joinBatchKeys(['12']), '12');
});

test('getCellLink: 占位字段为空时不生成星尘坏链接', () => {
  const trace = { name: 'TraceId', url: 'http://trace/{TraceId}', text: '追踪' } as DataField;
  assert.equal(getCellLink(trace, { traceId: '' }), '');
  assert.equal(getCellLink(trace, {}), '');
  assert.equal(getCellLink(trace, { TraceId: 'abc' }), 'http://trace/abc');
  // 没有行占位符的静态链接不受空行值影响
  assert.equal(getCellLink({ name: 'Members', url: '/Admin/TenantUser/Manage?tenantId=1' } as DataField, {}), '/Admin/TenantUser/Manage?tenantId=1');
});
