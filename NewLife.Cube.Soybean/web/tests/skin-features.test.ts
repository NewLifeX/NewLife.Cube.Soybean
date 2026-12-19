import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataField } from '@newlifex/cube';
import { buildSearchControl } from '../src/views/dynamic/shared';
import { buildSearchParams, mapUrlParamsToSearchValues } from '../src/shared/query';
import { normalizeColor, resolveCellColor, resolveRowStyle } from '../src/shared/cell-style';
import { normalizeNotifyItem, normalizeNotifyList, parseSseBlock, parseUnreadCount } from '../src/shared/notify';
import {
  columnFixedOf,
  parseColumnPrefs,
  serializeColumnPrefs,
  setColumnFixed
} from '../src/shared/column-prefs';
import { getCellRenderer, getToolbarRenderer, registerCellRenderer, registerToolbarRenderer } from '../src/shared/renderers';

function field(partial: Partial<DataField> & { name: string }): DataField {
  return partial as DataField;
}

test('search-control: 数据源/枚举优先于数值类型', () => {
  const withSource = buildSearchControl(
    field({ name: 'RoleId', typeName: 'Int32', dataSource: { 1: '管理员', 2: '普通' } })
  );
  assert.equal(withSource.kind, 'select');

  const multi = buildSearchControl(
    field({ name: 'RoleId', typeName: 'Int32', dataSource: { 1: 'A' }, multiple: true })
  );
  assert.equal(multi.kind, 'multiSelect');

  const bool = buildSearchControl(field({ name: 'Enable', typeName: 'Boolean' }));
  assert.equal(bool.kind, 'bool');
});

test('search-control: 区间字段按类型拆分日期/数值/时长', () => {
  const date = buildSearchControl(field({ name: 'dtStart', typeName: 'DateTime', kind: 'range', end: 'dtEnd' }));
  assert.equal(date.kind, 'datetimeRange');
  assert.equal(date.endKey, 'dtEnd');

  const day = buildSearchControl(field({ name: 'start', typeName: 'Date', kind: 'range' }));
  assert.equal(day.kind, 'dateRange');

  const number = buildSearchControl(field({ name: 'score', typeName: 'Int32', kind: 'range' }));
  assert.equal(number.kind, 'numberRange');

  const span = buildSearchControl(field({ name: 'duration', typeName: 'TimeSpan', kind: 'range' }));
  assert.equal(span.kind, 'timeSpanRange');
});

test('search-control: 附件/地区/LOV/用户识别', () => {
  assert.equal(buildSearchControl(field({ name: 'Avatar', itemType: 'image' })).kind, 'fileExists');
  assert.equal(buildSearchControl(field({ name: 'File', itemType: 'file-pdf' })).kind, 'fileExists');
  assert.equal(buildSearchControl(field({ name: 'AreaId', itemType: 'area3', typeName: 'Int32' })).kind, 'area');
  assert.equal(buildSearchControl(field({ name: 'Kind', lovCode: 'Enum.Kind' })).kind, 'lov');
  assert.equal(buildSearchControl(field({ name: 'Kinds', lovCode: 'Enum.Kind', multiple: true })).kind, 'lovMulti');

  // 大基数关联（日志用户）走远程模糊选择，提交用户编号
  const user = buildSearchControl(field({ name: 'UserId', typeName: 'Int32', itemType: 'user' }));
  assert.equal(user.kind, 'user');
  assert.equal(user.key, 'UserId');
});

test('search-control: 关键字按字段名提交，字符串数据源仍渲染下拉', () => {
  const q = buildSearchControl(field({ name: 'q', kind: 'keyword' }));
  assert.equal(q.kind, 'keyword');
  assert.equal(q.key, 'q');

  // 日志搜索字段名为 Q，提交参数名必须跟随字段名
  const upper = buildSearchControl(field({ name: 'Q', kind: 'keyword' }));
  assert.equal(upper.kind, 'keyword');
  assert.equal(upper.key, 'Q');

  const category = buildSearchControl(field({ name: 'Category', typeName: 'String', dataSource: { A: 'A' } }));
  assert.equal(category.kind, 'select');
  assert.equal(category.key, 'Category');
});

test('search-control: 优先使用 /meta 下发的 queryName 作为提交参数名', () => {
  const role = buildSearchControl(
    field({ name: 'RoleId', queryName: 'roleId', typeName: 'Int32', dataSource: { 1: '管理员' } })
  );
  assert.equal(role.kind, 'select');
  assert.equal(role.key, 'roleId');

  const range = buildSearchControl(
    field({ name: 'UpdateTime', queryName: 'dtStart', typeName: 'DateTime', kind: 'range', end: 'dtEnd' })
  );
  assert.equal(range.kind, 'datetimeRange');
  assert.equal(range.key, 'dtStart');
  assert.equal(range.endKey, 'dtEnd');

  const user = buildSearchControl(field({ name: 'UserId', queryName: 'userId', itemType: 'user' }));
  assert.equal(user.kind, 'user');
  assert.equal(user.key, 'userId');

  // 后端若把 Q 的 queryName 下发为 q，也要能识别成关键字控件
  const keyword = buildSearchControl(field({ name: 'Q', queryName: 'q', kind: 'keyword' }));
  assert.equal(keyword.kind, 'keyword');
  assert.equal(keyword.key, 'q');
});

test('query: 区间/布尔参数拼接', () => {
  const params = buildSearchParams(
    {
      dtStart: ['2024-01-01', '2024-01-31'],
      score: [10, 20],
      enable: 1,
      keyword: 'abc',
      empty: ''
    },
    [
      { name: 'dtStart', kind: 'datetimeRange', key: 'dtStart', endKey: 'dtEnd' },
      { name: 'score', kind: 'numberRange', key: 'score', endKey: 'scoreEnd' },
      { name: 'enable', kind: 'bool', key: 'enable' },
      { name: 'keyword', kind: 'text', key: 'keyword' }
    ]
  );
  assert.deepEqual(params, {
    dtStart: '2024-01-01',
    dtEnd: '2024-01-31',
    score: 10,
    scoreEnd: 20,
    enable: 1,
    keyword: 'abc'
  });
});

test('query: URL 参数回填区间与布尔', () => {
  const values = mapUrlParamsToSearchValues(
    { dtStart: '2024-01-01', dtEnd: '2024-01-31', enable: '0' },
    [
      { name: 'dtStart', kind: 'datetimeRange', key: 'dtStart', endKey: 'dtEnd' },
      { name: 'enable', kind: 'bool', key: 'enable' }
    ]
  );
  assert.deepEqual(values, { dtStart: ['2024-01-01', '2024-01-31'], enable: '0' });
});

test('cell-style: 颜色白名单与值映射', () => {
  assert.equal(normalizeColor('danger'), 'var(--el-color-danger)');
  assert.equal(normalizeColor('#f5222d'), '#f5222d');
  assert.equal(normalizeColor('javascript:alert(1)'), '');
  assert.equal(normalizeColor('expression(alert(1))'), '');

  const colors = resolveCellColor(field({ name: 'Level', props: { colors: { '1': 'success', '2': 'danger' } } }), 2);
  assert.equal(colors, 'var(--el-color-danger)');

  const fixedColor = resolveCellColor(field({ name: 'X', props: { color: '#123456' } }), 'v');
  assert.equal(fixedColor, '#123456');

  const boolColor = resolveCellColor(field({ name: 'Enable', props: { booleanColor: ['success', 'info'] } }), true);
  assert.equal(boolColor, 'var(--el-color-success)');
});

test('cell-style: 行底色按字段取值', () => {
  const fields = [
    field({ name: 'Level', props: { rowColorField: 'Level', colors: { High: 'warning' } } })
  ];
  assert.deepEqual(resolveRowStyle(fields, { Level: 'High' }), { background: 'var(--el-color-warning)' });
  assert.deepEqual(resolveRowStyle(fields, { Level: 'Low' }), {});
  assert.deepEqual(resolveRowStyle([field({ name: 'X', props: { rowColor: '#eee' } })], {}), { background: '#eee' });
});

test('column-prefs: 固定列持久化与恢复', () => {
  let prefs = parseColumnPrefs(null);
  assert.equal(columnFixedOf(prefs, 'Name'), undefined);

  prefs = setColumnFixed(prefs, 'Name', 'left');
  assert.equal(columnFixedOf(prefs, 'name'), 'left');

  const restored = parseColumnPrefs(serializeColumnPrefs(prefs));
  assert.equal(columnFixedOf(restored, 'Name'), 'left');

  prefs = setColumnFixed(prefs, 'Name', '');
  assert.equal(columnFixedOf(prefs, 'Name'), undefined);
});

test('notify: 归一与 SSE 解析', () => {
  const item = normalizeNotifyItem({
    Id: 9,
    BizId: 'task:1',
    Title: '部署完成',
    Content: '生产环境部署完成',
    Read: 0,
    Shared: true,
    Handled: false,
    CreateTime: '2026-11-23 12:30:45'
  });
  assert.equal(item.id, '9');
  assert.equal(item.bizId, 'task:1');
  assert.equal(item.title, '部署完成');
  assert.equal(item.read, false);
  assert.equal(item.shared, true);

  const list = normalizeNotifyList({ data: { items: [{ id: 1, title: 'a' }, { id: 2, title: 'b' }] } });
  assert.equal(list.length, 2);
  assert.equal(list[1].title, 'b');

  assert.equal(parseUnreadCount({ data: { count: 7 } }), 7);
  assert.equal(parseUnreadCount({ data: { count: -1 } }), 0);

  const event = parseSseBlock('id: 12\nevent: notification\ndata: {"id":12,"title":"x"}');
  assert.equal(event?.event, 'notification');
  assert.equal(event?.id, '12');
  assert.deepEqual(event?.data, { id: 12, title: 'x' });

  assert.equal(parseSseBlock(': ping'), null);
});

test('renderers: 注册后可查询（大小写不敏感）', () => {
  registerToolbarRenderer('MyAction', () => true);
  assert.equal(typeof getToolbarRenderer('myaction'), 'function');

  registerCellRenderer('MyCell', () => 'ok');
  assert.equal(getCellRenderer('MYCELL')?.({ name: 'x' } as DataField, {}), 'ok');
});
