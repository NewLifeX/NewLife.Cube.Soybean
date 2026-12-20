import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formDraftScope,
  readDraft,
  removeDraft,
  removeSavedDraft,
  writeDraft
} from '../src/shared/form-draft';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    dump: () => map
  };
}

test('表单草稿：按接口+主键+模式隔离，写入后可读取，合法新修订才可删除', () => {
  const storage = memoryStorage();
  const scope = formDraftScope({ namespace: 'cube', collection: '/Admin/Role', key: 3, mode: 'edit' });
  const other = formDraftScope({ namespace: 'cube', collection: '/Admin/Role', key: 4, mode: 'edit' });
  assert.notEqual(scope, other);

  const draft = writeDraft(storage, scope, { Name: '管理员', Enable: true, Count: 2 });
  assert.deepEqual(readDraft(storage, scope), draft);
  assert.equal(readDraft(storage, other), null);

  assert.equal(removeSavedDraft(storage, scope, 'stale-revision'), false);
  assert.ok(readDraft(storage, scope));
  assert.equal(removeSavedDraft(storage, scope, draft.revision), true);
  assert.equal(readDraft(storage, scope), null);
});

test('表单草稿：慢保存期间的新草稿不会被旧修订的保存成功删除', () => {
  const storage = memoryStorage();
  const scope = formDraftScope({ namespace: 'cube', collection: '/Admin/Parameter', mode: 'add' });
  const submitted = writeDraft(storage, scope, { Name: 'A' });
  const newer = writeDraft(storage, scope, { Name: 'A2' });

  assert.equal(removeSavedDraft(storage, scope, submitted.revision), false);
  assert.deepEqual(readDraft(storage, scope), newer);
  removeDraft(storage, scope);
  assert.equal(readDraft(storage, scope), null);
});

test('表单草稿：损坏或原型污染内容不恢复，空值返回 null', () => {
  const storage = memoryStorage();
  const scope = 'broken';
  storage.setItem(`soybean-form-draft:${scope}`, '{');
  assert.equal(readDraft(storage, scope), null);
  storage.setItem(`soybean-form-draft:${scope}`, '{"revision":"1","values":{"__proto__":{"polluted":true}}}');
  assert.equal(readDraft(storage, scope), null);
  storage.setItem(`soybean-form-draft:${scope}`, JSON.stringify({ revision: '1', values: { Name: 'ok', Bad: { x: 1 } } }));
  assert.deepEqual(readDraft(storage, scope), { revision: '1', values: { Name: 'ok' } });
});
