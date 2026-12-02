import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findFieldKey, getFieldValue, hasField, keepFieldKey } from '../src/shared/field-lookup';
import { rowValue } from '../src/shared/query';
import { buildTreeRows, detectParentField, treeRowValue } from '../src/shared/tree-data';
import { normalizeDbList, normalizeDiffList, normalizeSchemaList } from '../src/shared/db-schema';
import { flattenRolePermissionTree } from '../src/shared/role-permission';
import type { RolePermissionNode } from '../src/shared/role-permission';
import { resolveUserCard } from '../src/shared/user-card';
import { getRowValue } from '../src/views/dynamic/shared';

test('field-lookup: 精确匹配优先于其它大小写变体', () => {
  const row = { Name: 'Pascal', name: 'camel' };

  assert.equal(getFieldValue(row, 'Name'), 'Pascal');
  assert.equal(getFieldValue(row, 'name'), 'camel');
  assert.equal(findFieldKey(row, 'Name'), 'Name');
  assert.equal(findFieldKey(row, 'name'), 'name');
});

test('field-lookup: 找不到精确键时忽略大小写匹配', () => {
  const row = { userid: 7, userId: 8, userID: 9 };

  assert.equal(getFieldValue(row, 'UserId'), 8);
  assert.equal(getFieldValue(row, 'USERID'), 7);
  assert.equal(findFieldKey(row, 'UserID'), 'userID');
  assert.equal(hasField(row, 'UserID'), true);
});

test('field-lookup: 兼容列表投影与 JSON camelCase 两种缩写口径', () => {
  assert.equal(getFieldValue({ aISwitch: true }, 'AISwitch'), true);
  assert.equal(getFieldValue({ aiSwitch: false }, 'AISwitch'), false);
  assert.equal(getFieldValue({ sqlPath: '/data' }, 'SQLPath'), '/data');
  assert.equal(getFieldValue({ ipAddress: '127.0.0.1' }, 'IPAddress'), '127.0.0.1');
});

test('field-lookup: 回写前移除同字段的大小写重复键', () => {
  assert.deepEqual(keepFieldKey({ userid: 1, userId: 2, userID: 3, Name: 'A' }, 'UserId'), {
    userId: 2,
    Name: 'A'
  });
  assert.deepEqual(keepFieldKey({ Name: 'A', name: 'B' }, 'Name'), { Name: 'A' });
  assert.deepEqual(keepFieldKey({ userid: 1 }, 'Name'), { userid: 1 });
});

test('field-lookup: 精确键为空值时不再回退到其它变体', () => {
  assert.equal(getFieldValue({ Name: null, name: 'camel' }, 'Name'), null);
  assert.equal(getFieldValue({}, 'Name'), undefined);
  assert.equal(getFieldValue({}, 'toString'), undefined);
  assert.equal(hasField({}, 'Name'), false);
});

test('query/tree-data: 行取值与父字段探测同样忽略大小写', () => {
  assert.equal(rowValue({ Id: 42 }, 'ID'), 42);
  assert.equal(treeRowValue({ Id: 42 }, 'id'), 42);

  const rows = [
    { Id: 2, Name: 'B', ParentId: 1 },
    { id: 1, name: 'A', parentid: 0 }
  ];
  assert.equal(detectParentField(rows), 'ParentId');

  const tree = buildTreeRows(rows, 'id');
  assert.equal(tree.length, 1);
  assert.equal(getFieldValue(tree[0], 'name'), 'A');
  const children = getFieldValue(tree[0], 'children') as Record<string, unknown>[];
  assert.equal(getFieldValue(children[0], 'name'), 'B');
});

test('dynamic shared: 字段取值忽略大小写', () => {
  assert.equal(getRowValue({ userid: 9 }, 'UserId'), 9);
  assert.equal(getRowValue({ UserID: 10 }, 'UserId'), 10);
});

test('db-schema: PascalCase 字段与 Data 包装均可归一化', () => {
  const list = normalizeDbList({
    Data: [
      {
        Name: 'main',
        Type: 'SQLite',
        Version: '3',
        Driver: 'SQLite',
        DriverVersion: '3.0',
        Entities: 5,
        Tables: 6,
        Backups: 1
      }
    ]
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'main');
  assert.equal(list[0].driverVersion, '3.0');
  assert.equal(list[0].entities, 5);

  const schemas = normalizeSchemaList({
    data: [
      {
        Name: 'User',
        TableName: 'User',
        DisplayName: '用户',
        Count: 10,
        Columns: [{ Name: 'Id', ColumnName: 'Id', PrimaryKey: true, Nullable: false, Length: 4 }]
      }
    ]
  });
  assert.equal(schemas[0].displayName, '用户');
  assert.equal(schemas[0].columns[0].name, 'Id');
  assert.equal(schemas[0].columns[0].primaryKey, true);

  const diffs = normalizeDiffList({
    data: [{ Name: 'User', ExtraColumns: ['Memo'], HasEntityModel: true, XmlFragment: '<x />' }]
  });
  assert.deepEqual(diffs[0].extraColumns, ['Memo']);
  assert.equal(diffs[0].hasEntityModel, true);
});

test('user-card: 契约字段忽略大小写', () => {
  const config = resolveUserCard({
    UserCard: {
      AvatarField: 'AvatarUrl',
      TitleField: 'DisplayName',
      SubtitleField: 'UserName',
      Relations: [
        {
          Key: 'custom',
          Title: '自定义关联',
          Entity: '/Admin/UserConnect',
          Query: { userId: '{id}' },
          Sort: 'Id',
          Desc: true,
          Columns: ['Provider'],
          Mask: ['OpenId']
        }
      ]
    }
  });

  assert.equal(config.avatarField, 'AvatarUrl');
  assert.equal(config.titleField, 'DisplayName');
  assert.equal(config.subtitleField, 'UserName');

  const relation = config.relations.find(item => item.key === 'custom');
  assert.equal(relation?.entity, '/Admin/UserConnect');
  assert.equal(relation?.desc, true);
  assert.deepEqual(relation?.columns, ['Provider']);
  assert.deepEqual(relation?.mask, ['OpenId']);
});

test('role-permission: 权限树节点字段忽略大小写', () => {
  const nodes = [
    {
      ID: 7,
      Name: 'Admin',
      DisplayName: '管理',
      Flags: [
        { Value: 1, Name: '查看' },
        { Value: 4, Name: '修改' }
      ],
      Children: [{ Id: 8, Name: 'Sub' }]
    }
  ] as unknown as RolePermissionNode[];

  const rows = flattenRolePermissionTree(nodes);
  assert.deepEqual(
    rows.map(row => row.id),
    [7, 8]
  );
  assert.equal(rows[0].displayName, '管理');
  assert.deepEqual(
    rows[0].flags.map(flag => flag.value),
    [1, 4]
  );
});
