import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRolePermissionSavePayload } from '../src/shared/role-permission';

test('角色权限保存：角色编辑且带权限串与正整数主键时生成 SavePermission 请求体', () => {
  assert.deepEqual(buildRolePermissionSavePayload('/Admin/Role', { Id: 3, Permission: '1#3,2#1' }), {
    roleId: 3,
    permission: '1#3,2#1'
  });

  // 元数据/响应字段大小写与显式 roleId 均兼容
  assert.deepEqual(buildRolePermissionSavePayload('Admin/Role/', { roleId: '8', Permission: '' }), {
    roleId: 8,
    permission: ''
  });
});

test('角色权限保存：非角色、缺少合法主键或权限字段时不生成专用保存请求', () => {
  assert.equal(buildRolePermissionSavePayload('/Admin/User', { Id: 3, Permission: '1#3' }), null);
  assert.equal(buildRolePermissionSavePayload('/Admin/Role', { Id: 0, Permission: '1#3' }), null);
  assert.equal(buildRolePermissionSavePayload('/Admin/Role', { Id: 'abc', Permission: '1#3' }), null);
  assert.equal(buildRolePermissionSavePayload('/Admin/Role', { Id: 3 }), null);
  assert.equal(buildRolePermissionSavePayload('/Admin/Role', { Id: 3, Permission: 7 }), null);
  assert.equal(buildRolePermissionSavePayload('', { Id: 3, Permission: '1#3' }), null);
});
