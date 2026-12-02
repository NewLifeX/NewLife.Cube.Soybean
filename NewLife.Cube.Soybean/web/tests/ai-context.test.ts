import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveAiPageContext } from '../src/shared/ai-context';
import { applyAiFillValues, registerAiFillTarget } from '../src/shared/ai-fill';

test('ai-context: 列表页解析区域与控制器', () => {
  const context = resolveAiPageContext('/Admin/User');

  assert.equal(context.page, 'list');
  assert.equal(context.mode, '');
  assert.equal(context.area, 'Admin');
  assert.equal(context.controller, 'User');
  assert.equal(context.target, 'Admin/User');
  assert.equal(context.id, 0);
  assert.equal(context.query, '');
});

test('ai-context: 小写与 kebab 路由还原为 PascalCase 控制器', () => {
  assert.equal(resolveAiPageContext('/admin/user').target, 'Admin/User');
  assert.equal(resolveAiPageContext('/projects/product-item').target, 'Projects/ProductItem');
});

test('ai-context: 表单动作路由区分新增与编辑', () => {
  const add = resolveAiPageContext('/Test/TestField/Add');
  assert.equal(add.page, 'form');
  assert.equal(add.mode, 'add');
  assert.equal(add.target, 'Test/TestField');

  const created = resolveAiPageContext('/Test/TestField/New');
  assert.equal(created.page, 'form');
  assert.equal(created.mode, 'add');

  const edit = resolveAiPageContext('/Test/TestField/Edit', { id: '5' });
  assert.equal(edit.page, 'form');
  assert.equal(edit.mode, 'edit');
  assert.equal(edit.id, 5);
});

test('ai-context: 详情路由支持查询编号、路径编号与查询条件', () => {
  const queryId = resolveAiPageContext('/Admin/User/Detail', { id: '7', _query: 'YWJj' });
  assert.equal(queryId.page, 'detail');
  assert.equal(queryId.mode, 'view');
  assert.equal(queryId.id, 7);
  assert.equal(queryId.query, 'YWJj');

  const pathId = resolveAiPageContext('/Admin/User/Detail/9');
  assert.equal(pathId.page, 'detail');
  assert.equal(pathId.mode, 'view');
  assert.equal(pathId.id, 9);
  assert.equal(pathId.target, 'Admin/User');
});

test('ai-context: 单段与根路径不误判控制器', () => {
  const workbench = resolveAiPageContext('/workbench/');
  assert.equal(workbench.page, 'list');
  assert.equal(workbench.area, '');
  assert.equal(workbench.controller, 'Workbench');
  assert.equal(workbench.target, 'Workbench');

  const root = resolveAiPageContext('/');
  assert.equal(root.controller, '');
  assert.equal(root.target, '');
});

test('ai-fill: 填充目标后进先出且可注销', () => {
  assert.equal(applyAiFillValues({ Name: 'none' }), false);

  const calls: Array<Record<string, unknown>> = [];
  const first = registerAiFillTarget(values => calls.push({ target: 1, ...values }));
  const unregisterSecond = registerAiFillTarget(values => calls.push({ target: 2, ...values }));

  assert.equal(applyAiFillValues({ Name: 'A' }), true);
  assert.deepEqual(calls, [{ target: 2, Name: 'A' }]);

  unregisterSecond();
  assert.equal(applyAiFillValues({ Name: 'B' }), true);
  assert.deepEqual(calls[1], { target: 1, Name: 'B' });

  unregisterSecond();
  first();
  assert.equal(applyAiFillValues({ Name: 'C' }), false);
});
