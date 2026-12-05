import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeUserSearchList, toUserSearchOption, unwrapUserSearchResponse } from '../src/shared/user-search';

test('user-search: 下拉显示名称/昵称/代码并提交数字编号', () => {
  // 昵称优先，附带代码区分同名
  assert.deepEqual(toUserSearchOption({ Id: 7, Code: 'stone', Name: 'stone', DisplayName: '大石头' }), {
    value: 7,
    label: '大石头（stone）'
  });

  // 没有昵称时回退用户名
  assert.deepEqual(toUserSearchOption({ Id: 8, Code: 'test', Name: '测试用户' }), {
    value: 8,
    label: '测试用户（test）'
  });

  // 名称与代码相同只显示一次
  assert.deepEqual(toUserSearchOption({ id: 9, code: 'admin', name: 'admin' }), {
    value: 9,
    label: 'admin'
  });

  // 编号无效直接丢弃
  assert.equal(toUserSearchOption({ Id: 0, Name: '无效' }), null);
  assert.equal(toUserSearchOption(null), null);
});

test('user-search: 批量归一兼容大小写字段并过滤无效行', () => {
  const list = normalizeUserSearchList([
    { Id: 1, Name: 'A', Code: 'a' },
    { id: 2, name: 'B' },
    { Id: 0, Name: '无效' },
    'bad'
  ]);

  assert.deepEqual(
    list.map(item => item.value),
    [1, 2]
  );
  assert.deepEqual(list[1], { value: 2, label: 'B' });
});

test('user-search: 响应信封拆解', () => {
  // axios 响应 → { code, message, data } → 数组
  const wrapped = { data: { code: 0, message: null, data: [{ Id: 3, DisplayName: '张三', Code: 'zs' }] } };
  assert.deepEqual(unwrapUserSearchResponse(wrapped), [{ value: 3, label: '张三（zs）' }]);

  // 直接数组与空响应
  assert.deepEqual(unwrapUserSearchResponse([{ Id: 4, Name: '李四' }]), [{ value: 4, label: '李四' }]);
  assert.deepEqual(unwrapUserSearchResponse({ data: { code: 0, data: null } }), []);
});
