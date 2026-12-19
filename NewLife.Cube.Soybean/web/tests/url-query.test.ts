import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapUrlParamsToSearchValues, pickListQuery } from '../src/shared/query';

test('pickListQuery 保留标量过滤参数并忽略页内 tab / from', () => {
  assert.deepEqual(
    pickListQuery({
      userId: '42',
      channel: 'InApp',
      tenantId: 2,
      tab: 'binds',
      from: '/Admin/User',
      empty: '   ',
      nil: null,
      list: ['7', '8']
    }),
    { userId: '42', channel: 'InApp', tenantId: '2', list: '7' }
  );
  assert.deepEqual(pickListQuery({}), {});
  assert.deepEqual(pickListQuery(null), {});
});

test('mapUrlParamsToSearchValues 支持 URL 参数与字段名大小写不一致', () => {
  const values = mapUrlParamsToSearchValues(
    { userid: '42', keyword: 'admin', start: '2026-01-01', end: '2026-01-31' },
    [
      { name: 'UserId', kind: 'user', key: 'UserId' },
      { name: 'Keyword', kind: 'keyword', key: 'Keyword' },
      { name: 'Start', kind: 'dateRange', key: 'Start', endKey: 'End' }
    ]
  );
  assert.deepEqual(values, {
    UserId: '42',
    Keyword: 'admin',
    Start: ['2026-01-01', '2026-01-31']
  });
});
