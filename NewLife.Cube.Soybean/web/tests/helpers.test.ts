import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatDecimal,
  formatGmk,
  formatInteger,
  formatMoney,
  formatPercent,
  formatTimeSpan,
  formatTimeStamp,
  isMinDate,
  parseDecimalScale,
  resolvePercentDivisor
} from '../src/shared/number-format';
import { buildTreeRows, detectParentField, flattenTreeRows } from '../src/shared/tree-data';
import { mergeColumnPrefs, moveColumn, parseColumnPrefs, setColumnVisible } from '../src/shared/column-prefs';
import {
  buildSearchParams,
  drillParentId,
  mapUrlParamsToSearchValues,
  resolvePageUrl,
  withAccessToken
} from '../src/shared/query';
import {
  applyPresetDefaults,
  isFieldRequired,
  isFieldVisible,
  resolveFormLayout,
  serializeSubmitModel
} from '../src/shared/form-preset';
import { flattenSearchMenus, searchMenus } from '../src/shared/menu-search';
import {
  applyLanguageToDocument,
  intersectLanguages,
  isRtl,
  normalizeLanguage,
  resolveLanguage
} from '../src/shared/site-language';
import { evaluatePassword, passwordsMatch, validatePassword } from '../src/shared/password-policy';
import { DEFAULT_USER_CARD, relationQuery, resolveUserCard } from '../src/shared/user-card';

test('number-format: percent 缩放与精度', () => {
  assert.equal(formatPercent(0.125), '13%');
  assert.equal(formatPercent(0.125, { scale: 2 }), '13%');
  assert.equal(formatPercent(0.125, { scale: 4 }), '12.50%');
  assert.equal(formatPercent(1250, { description: '万分之一' }), '13%');
  assert.equal(formatPercent(500, { description: '千分之一', scale: 4 }), '50.00%');
  assert.equal(formatPercent('', {}), '');
  assert.equal(resolvePercentDivisor('1/1000'), 1000);
  assert.equal(resolvePercentDivisor('百分之一'), 100);
  assert.equal(resolvePercentDivisor('无'), 1);
});

test('number-format: money/decimal/integer/gmk', () => {
  assert.equal(formatMoney(1234.5), '1,234.50');
  assert.equal(formatMoney(undefined), '');
  assert.equal(formatDecimal(3.1, 3), '3.100');
  assert.equal(formatDecimal('abc', 2), 'abc');
  assert.equal(parseDecimalScale('decimal(18,4)'), 4);
  assert.equal(parseDecimalScale('decimal', 3), 3);
  assert.equal(formatInteger(1234.9), '1,234');
  assert.equal(formatGmk(512), '512');
  assert.equal(formatGmk(2048), '2.00K');
  assert.equal(formatGmk(3 * 1024 * 1024), '3.00M');
  assert.equal(formatGmk(-2048), '-2.00K');
});

test('number-format: timespan/timestamp/min-date', () => {
  assert.equal(formatTimeSpan(3661), '01:01:01');
  assert.equal(formatTimeSpan(90, { description: '单位分钟' }), '01:30:00');
  assert.equal(formatTimeSpan(1500, { description: '单位毫秒' }), '00:00:01.5');
  assert.equal(formatTimeSpan(3661, { itemType: 'TimeSpan:mm:ss' }), '01:01');
  assert.equal(isMinDate('0001-01-01T00:00:00'), true);
  assert.equal(isMinDate('2024-01-01'), false);
  assert.equal(formatTimeStamp(0), '');
  const text = formatTimeStamp(1700000000, { itemType: 'Time:yyyy' });
  assert.equal(text.length, 4);
});

test('tree-data: 父字段识别与三层组装', () => {
  const rows = [
    { id: 3, name: 'C', parentId: 2 },
    { id: 1, name: 'A', parentId: 0 },
    { id: 2, name: 'B', parentId: 1 }
  ];
  assert.equal(detectParentField(rows), 'parentId');

  const tree = buildTreeRows(rows, 'id');
  assert.equal(tree.length, 1);
  assert.equal(tree[0].name, 'A');
  const children = tree[0].children as Array<Record<string, unknown>>;
  assert.equal(children[0].name, 'B');
  assert.equal((children[0].children as Array<Record<string, unknown>>)[0].name, 'C');

  const flat = flattenTreeRows(tree);
  assert.deepEqual(
    flat.map(item => item.name),
    ['A', 'B', 'C']
  );
});

test('tree-data: 环状数据不丢行且不死循环', () => {
  const rows = [
    { id: 1, name: 'A', parentId: 2 },
    { id: 2, name: 'B', parentId: 1 },
    { id: 3, name: 'C', parentId: 0 }
  ];
  const tree = buildTreeRows(rows, 'id');
  const names = flattenTreeRows(tree).map(item => item.name);
  assert.equal(names.includes('A'), true);
  assert.equal(names.includes('B'), true);
  assert.equal(names.includes('C'), true);
});

test('tree-data: 无父字段原样返回', () => {
  const rows = [{ id: 1, name: 'A' }];
  assert.equal(buildTreeRows(rows, 'id'), rows);
  assert.equal(buildTreeRows([], 'id').length, 0);
});

test('column-prefs: 排序、显隐与持久化', () => {
  const fields = [
    { name: 'Id', visible: true },
    { name: 'Name', visible: true },
    { name: 'Secret', visible: false }
  ];

  const merged = mergeColumnPrefs(fields, { order: ['Name'], hidden: ['id'] });
  assert.deepEqual(
    merged.map(item => item.name),
    ['Name', 'Id', 'Secret']
  );
  assert.equal(merged[1].visible, false);
  assert.equal(merged[2].visible, false);

  const moved = moveColumn({ order: [], hidden: [] }, ['A', 'B', 'C'], 'C', -1);
  assert.deepEqual(moved.order, ['A', 'C', 'B']);

  const hidden = setColumnVisible({ order: [], hidden: [] }, 'Name', false);
  assert.deepEqual(hidden.hidden, ['name']);
  const shown = setColumnVisible(hidden, 'Name', true);
  assert.deepEqual(shown.hidden, []);

  assert.deepEqual(parseColumnPrefs('bad'), { order: [], hidden: [] });
  assert.deepEqual(parseColumnPrefs('{"order":["A"],"hidden":["B"]}'), { order: ['A'], hidden: ['B'] });
});

test('query: 搜索参数与区间拆分', () => {
  const controls = [
    { name: 'Name', kind: 'text' as const, key: 'Q' },
    { name: 'CreateTime', kind: 'range' as const, key: 'dtStart', endKey: 'dtEnd' },
    { name: 'Enable', kind: 'fileExists' as const, key: 'enable' }
  ];

  const params = buildSearchParams(
    { Q: 'abc', dtStart: ['2024-01-01', ''], enable: true, empty: '' },
    controls
  );
  assert.deepEqual(params, { Q: 'abc', dtStart: '2024-01-01', enable: 1 });

  const values = mapUrlParamsToSearchValues({ dtStart: '2024-01-01', dtEnd: '2024-02-01' }, controls);
  assert.deepEqual(values, { dtStart: ['2024-01-01', '2024-02-01'] });
});

test('query: 链接占位符与下钻', () => {
  assert.equal(resolvePageUrl('/Admin/User/Detail/{Id}', { id: 42 }), '/Admin/User/Detail/42');
  assert.equal(
    resolvePageUrl('/Admin/User?q={page:Q}&id={Id}', { id: 7 }, { Q: '张三' }),
    '/Admin/User?q=%E5%BC%A0%E4%B8%89&id=7'
  );
  assert.equal(drillParentId('/Cube/Area?parentId=110000', '/Cube/Area'), '110000');
  assert.equal(drillParentId('/Cube/Area?parentId=0', '/Cube/Area'), '');
  assert.equal(drillParentId('/Other/Area?parentId=1', '/Cube/Area'), '');
  assert.equal(withAccessToken('/api/Test/Export?format=Csv', 'abc'), '/api/Test/Export?format=Csv&access_token=abc');
  assert.equal(withAccessToken('/api/Test/Export', null), '/api/Test/Export');
});

test('form-preset: 默认值/布局/虚拟字段/多选序列化', () => {
  const fields = [
    { name: 'Title', category: '', required: true },
    { name: 'Kind', category: '基本信息' },
    { name: 'Tags', category: '基本信息' },
    { name: 'DisplayName', category: '扩展', mapField: 'UserId' }
  ];
  const preset = {
    patch: {
      Title: { defaultValue: '未命名', requiredWhen: () => true },
      Kind: { visibleWhen: () => false }
    }
  };

  const model = applyPresetDefaults({ Title: '' }, fields, preset);
  assert.equal(model.Title, '未命名');
  assert.equal(isFieldVisible(fields[1], model, preset), false);
  assert.equal(isFieldRequired(fields[0], model, preset), true);

  assert.equal(resolveFormLayout([{ name: 'A', category: '' }]), 'flat');
  assert.equal(resolveFormLayout(fields), 'sections');
  assert.equal(resolveFormLayout(fields, { groupBy: 'tabs' }), 'tabs');

  const payload = serializeSubmitModel(fields, {
    Title: 'A',
    Kind: 1,
    Tags: ['a', 'b'],
    DisplayName: '张三'
  });
  assert.deepEqual(payload, { Title: 'A', Kind: 1, Tags: 'a,b' });
});

test('menu-search: 名称/路径/拼音与多关键字', () => {
  const menus = [
    {
      displayName: '系统管理',
      children: [
        { displayName: '用户管理', url: '/Admin/User' },
        { displayName: '角色管理', url: '/Admin/Role' },
        { displayName: '隐藏菜单', url: '/Admin/Hidden', visible: false }
      ]
    },
    { displayName: '测试中心', children: [{ displayName: '字段类型测试', url: '/Test/TestField' }] }
  ];

  assert.equal(flattenSearchMenus(menus).length, 4);
  assert.equal(searchMenus(menus, '用户')[0].path, '/Admin/User');
  assert.equal(searchMenus(menus, '/Admin/Role')[0].title, '角色管理');
  assert.equal(searchMenus(menus, 'yonghu')[0].path, '/Admin/User');
  assert.equal(searchMenus(menus, 'yhgl')[0].path, '/Admin/User');
  assert.equal(searchMenus(menus, '系统 密码不存在').length, 0);
  assert.equal(searchMenus(menus, '隐藏')[0].path, '/Admin/Hidden');
});

test('site-language: 语言链路与交集', () => {
  const supported = ['zh-CN', 'en-US', 'ja-JP'];
  assert.equal(normalizeLanguage('zh_CN', supported), 'zh-CN');
  assert.equal(normalizeLanguage('fr-FR', supported), '');

  assert.deepEqual(resolveLanguage({ query: 'ja', supported }), { language: 'ja-JP', source: 'query' });
  assert.deepEqual(resolveLanguage({ stored: 'en', supported }), { language: 'en-US', source: 'storage' });
  assert.deepEqual(resolveLanguage({ browser: ['fr-FR', 'ja-JP'], supported }), {
    language: 'ja-JP',
    source: 'browser'
  });
  assert.deepEqual(resolveLanguage({ supported, browser: [] }), { language: 'en-US', source: 'fallback' });
  assert.deepEqual(
    resolveLanguage({ stored: 'zh-CN', locked: true, lockedLanguage: 'en-US', supported }),
    { language: 'en-US', source: 'locked' }
  );

  assert.deepEqual(intersectLanguages(['zh-Hans', 'en', 'fr'], supported), ['zh-CN', 'en-US']);
  assert.equal(isRtl('ar-SA'), true);
  assert.equal(isRtl('zh-CN'), false);
  assert.doesNotThrow(() => applyLanguageToDocument('ar-SA'));
});

test('password-policy: 强度与策略校验', () => {
  assert.equal(evaluatePassword('').level, 'weak');
  assert.equal(evaluatePassword('abc123').strength, 1);
  assert.equal(evaluatePassword('Abc12345').level, 'fair');
  assert.equal(evaluatePassword('Abc12345!xyz').level, 'strong');

  assert.deepEqual(validatePassword('abc', { minLength: 6 }), ['minLength']);
  assert.deepEqual(
    validatePassword('abcdef', { requireUpper: true, requireDigit: true }),
    ['upper', 'digit']
  );
  assert.equal(passwordsMatch('a', 'a'), true);
  assert.equal(passwordsMatch('a', 'b'), false);
});

test('user-card: 契约归一、缺失回退与查询模板', () => {
  // 无契约时使用内置 fallback
  const fallback = resolveUserCard(undefined);
  assert.equal(fallback.relations.length, DEFAULT_USER_CARD.relations.length);
  assert.equal(fallback.titleField, 'DisplayName');

  // 后端只下发部分关系时补齐内置维度，并合并查询模板
  const card = resolveUserCard({
    userCard: {
      titleField: 'NickName',
      relations: [
        { key: 'logs', title: '审计', entity: 'Admin/Log', query: { id: '{id}', category: 'Audit' } },
        { key: 'custom', title: '自定义', entity: '/Admin/Custom' }
      ]
    }
  });
  assert.equal(card.titleField, 'NickName');
  assert.equal(card.relations[0].key, 'logs');
  assert.equal(card.relations[0].entity, '/Admin/Log');
  assert.equal(card.relations[0].query?.userId, '{id}');
  assert.equal(card.relations[0].query?.category, 'Audit');
  assert.equal(card.relations[1].key, 'custom');
  assert.equal(card.relations.length, DEFAULT_USER_CARD.relations.length + 1);

  assert.deepEqual(relationQuery(card.relations[0], 42), { userId: '42', category: 'Audit' });

  // 非法契约回退内置
  assert.equal(resolveUserCard({ userCard: 'bad' }).relations.length, DEFAULT_USER_CARD.relations.length);
});
