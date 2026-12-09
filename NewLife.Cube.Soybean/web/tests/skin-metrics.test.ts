import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataField } from '@newlifex/cube';
import {
  isUserMapProvider,
  keepSelectedMapOption,
  normalizeMapKey,
  readMapProvider,
  readMapRowKey,
  readMapRowLabel,
  resolveMapSearchSource,
  toMapSearchOptions
} from '../src/shared/map-provider';
import {
  estimateColumnWidth,
  isFixedWidthRange,
  rangeColumnClasses,
  readColumnWidthRange,
  resolveDeclaredColumnWidth
} from '../src/shared/column-width';
import {
  auditColumnClasses,
  auditColumnRole,
  isAuditLogPage,
  resolvePurposeColumnRange
} from '../src/shared/audit-layout';
import {
  cronSegmentCount,
  describeCron,
  describeCronSegment,
  isCompleteCron,
  joinCron,
  normalizeCronWeek,
  splitCron
} from '../src/shared/cron';
import {
  CHINA_MAP_NAME,
  ensureChinaMapName,
  hasChartData,
  hasMapSeries,
  normalizeMapOption,
  normalizeProvinceName,
  toProvinceShortName
} from '../src/shared/chart-map';
import {
  applyPermissionBatch,
  applyPermissionBatchToMap,
  collectOwnedFlags,
  readRestricted,
  resolveOwnedFlags
} from '../src/shared/role-permission';
import type { RolePermissionRow } from '../src/shared/role-permission';
import { buildQueryPrefill, collectFieldMapKeys, resolveQueryPrefillKey } from '../src/shared/form-prefill';
import { buildSearchControl } from '../src/views/dynamic/shared';

/* ---------------- SPA-20r 关联字段模糊搜索 ---------------- */

test('SPA-20r 外键搜索项有 mapProvider 无数据源时用远程模糊而非数值区间', () => {
  const control = buildSearchControl({
    name: 'TenantId',
    typeName: 'Int32',
    mapField: 'TenantId',
    mapProvider: { entity: 'Tenant', key: 'Id', display: 'Name', table: 'Tenant' }
  } as unknown as DataField);

  assert.equal(control.kind, 'map');
  assert.equal(control.key, 'TenantId');
});

test('SPA-20r 有 dataSource 的外键仍用下拉（不走远程）', () => {
  const control = buildSearchControl({
    name: 'TenantId',
    typeName: 'Int32',
    mapField: 'TenantId',
    mapProvider: { entity: 'Tenant', key: 'Id' },
    dataSource: { '1': '总部', '2': '分部' }
  } as unknown as DataField);

  assert.equal(control.kind, 'select');
});

test('SPA-20r 无数据源无映射的纯数值列不渲染搜索项', () => {
  const plain = buildSearchControl({ name: 'Logins', typeName: 'Int32' } as DataField);
  assert.equal(plain.kind, 'hidden');

  const ranged = buildSearchControl({ name: 'Logins', typeName: 'Int32', kind: 'range' } as DataField);
  assert.equal(ranged.kind, 'numberRange', '显式区间搜索保留数值区间');
});

test('SPA-20r 用户实体走 /Cube/UserSearch，其它实体走 /api/Admin/{entity}', () => {
  const user = resolveMapSearchSource(readMapProvider({ mapProvider: { entity: 'User', key: 'Id' } }));
  assert.equal(user?.url, '/Cube/UserSearch');
  assert.equal(user?.keywordParam, 'key');

  // 非 User 实体：真实路由是 /api/{area}/{controller}，Admin 是区域不是控制器
  const tenant = resolveMapSearchSource(readMapProvider({ mapProvider: { entity: 'Tenant', key: 'Id' } }));
  assert.equal(tenant?.url, '/api/Admin/Tenant', '元数据缺 area 时按 Admin 兜底');
  // 关键字参数统一用 key：实测 ?q=xxx 在多数实体上得 0 行
  assert.equal(tenant?.keywordParam, 'key');
  assert.equal(tenant?.withPageSize, true);

  // 后端已下发的 area 优先，不能硬编码 Admin
  const cubeEntity = resolveMapSearchSource(
    readMapProvider({ mapProvider: { entity: 'Area', key: 'Id', area: 'Cube' } })
  );
  assert.equal(cubeEntity?.url, '/api/Cube/Area');
  assert.equal(readMapProvider({ mapProvider: { entity: 'Area', area: 'Cube' } })?.area, 'Cube');

  assert.equal(isUserMapProvider({ entity: 'user' }), true);
  assert.equal(isUserMapProvider({ entity: 'Tenant' }), false);
});

test('SPA-20r mapProvider 与键值大小写容错，候选行归一为下拉选项', () => {
  // PascalCase 元数据
  const provider = readMapProvider({ MapProvider: { Entity: 'Tenant', Key: 'Id', Display: 'Name' } });
  assert.equal(provider?.entity, 'Tenant');

  const options = toMapSearchOptions(
    [
      { Id: 2, Name: '总部' },
      { id: 3, name: '分部' },
      { id: 2, name: '重复' },
      { id: null, name: '无键' }
    ],
    provider
  );
  assert.deepEqual(options, [
    { value: 2, label: '总部' },
    { value: 3, label: '分部' }
  ]);

  assert.equal(readMapRowKey({ tenantId: '7' }, { key: 'TenantId' }), 7);
  assert.equal(readMapRowLabel({ Id: 9 }, { key: 'Id', display: 'Name' }), '9');
});

test('SPA-20r 关联键提交数字、选中项保留在候选中', () => {
  assert.equal(normalizeMapKey('12'), 12);
  assert.equal(normalizeMapKey(''), undefined);
  assert.equal(normalizeMapKey('abc'), 'abc');

  const kept = keepSelectedMapOption([{ value: 2, label: 'B' }], { value: 1, label: 'A' });
  assert.deepEqual(
    kept.map(item => item.value),
    [1, 2]
  );
});

/* ---------------- SPA-21s 列宽区间 ---------------- */

test('SPA-21s 声明 min/max 的列得到区间，未声明的列不参与', () => {
  assert.deepEqual(readColumnWidthRange({ name: 'Remark', minWidth: 320, columnMaxWidth: 640 }), {
    minWidth: 320,
    maxWidth: 640
  });
  assert.equal(readColumnWidthRange({ name: 'Name', typeName: 'String' }), undefined);
});

test('SPA-21s 只声明一边时补默认上下限，区间相等等价固定宽度', () => {
  assert.deepEqual(readColumnWidthRange({ minWidth: 200 }), { minWidth: 200, maxWidth: 420 });
  assert.deepEqual(readColumnWidthRange({ columnMaxWidth: 100 }), { minWidth: 100, maxWidth: 100 });
  assert.equal(isFixedWidthRange({ minWidth: 100, maxWidth: 100 }), true);
});

test('SPA-21s 上下限倒置时按 min 收敛，并给出区间列类名', () => {
  assert.deepEqual(readColumnWidthRange({ minWidth: 500, columnMaxWidth: 200 }), {
    minWidth: 500,
    maxWidth: 500
  });
  assert.deepEqual(rangeColumnClasses({ minWidth: 1, maxWidth: 2 }, ['custom']), ['custom', 'entity-list__col-range']);
  assert.deepEqual(rangeColumnClasses(undefined), []);
});

test('SPA-21s 区间列估算出落在区间内的具体列宽（含日志真实四组）', () => {
  // 内容短：落在最小值
  assert.equal(estimateColumnWidth({ minWidth: 320, maxWidth: 640 }, 'Remark', ['ok']), 320);
  // 内容长：撑到上限，超过上限的文本交给省略 + 悬浮
  assert.equal(estimateColumnWidth({ minWidth: 320, maxWidth: 640 }, 'Remark', ['长'.repeat(200)]), 640);
  // 长度介于两者之间：随内容变大，且不再钉死最小值
  const medium = estimateColumnWidth({ minWidth: 120, maxWidth: 220 }, 'Action', ['中'.repeat(10)]);
  assert.ok(medium > 120 && medium < 220, `expected 120<${medium}<220`);
  // 中文按 2 个半角宽度计：4 个汉字应明显宽于同数量的半角字符
  const cn = estimateColumnWidth({ minWidth: 60, maxWidth: 400 }, 'h', ['中文中文']);
  const en = estimateColumnWidth({ minWidth: 60, maxWidth: 400 }, 'h', ['abcd']);
  assert.ok(cn > en, `expected ${cn} > ${en}`);
  // min === max 等价固定宽度
  assert.equal(estimateColumnWidth({ minWidth: 100, maxWidth: 100 }, 'h', ['任意很长的内容']), 100);

  // 日志页真实四组：短内容不越过最小值，长内容可越过最小值而不越上限
  const cases: Array<[number, number]> = [
    [320, 640],
    [120, 220],
    [80, 160],
    [90, 160]
  ];
  for (const [min, max] of cases) {
    const short = estimateColumnWidth({ minWidth: min, maxWidth: max }, 'H', ['x']);
    const long = estimateColumnWidth({ minWidth: min, maxWidth: max }, 'H', ['x'.repeat(80)]);
    assert.equal(short, min);
    assert.ok(long > min && long <= max, `${min}-${max} -> ${long}`);
  }
});

test('SPA-21s 最终列宽以声明宽度优先，否则用估算值', () => {
  const range = { minWidth: 320, maxWidth: 640 };
  assert.equal(resolveDeclaredColumnWidth(range, 200, 500), 200, '数字 width 优先');
  assert.equal(resolveDeclaredColumnWidth(range, 'auto', 500), 500);
  assert.equal(resolveDeclaredColumnWidth(range, undefined, 900), 640, '估算值越界要收敛');
  assert.equal(resolveDeclaredColumnWidth(undefined, undefined, 500), undefined, '无区间不声明');
  assert.equal(resolveDeclaredColumnWidth(range, undefined, undefined), 320);
});

/* ---------------- SPA-30r 图表入口与离线地图 ---------------- */

test('SPA-30r 空图表数据不显示入口，有配置才显示', () => {
  assert.equal(hasChartData([]), false);
  assert.equal(hasChartData(null), false);
  assert.equal(hasChartData([{}]), false);
  assert.equal(hasChartData([{ series: [{ type: 'bar' }] }]), true);
});

test('SPA-30r 识别地图系列并补齐地图名', () => {
  const charts = [{ series: [{ type: 'map', data: [{ name: '北京市', value: 3 }] }] }];
  assert.equal(hasMapSeries(charts), true);
  assert.equal(hasMapSeries([{ series: [{ type: 'bar' }] }]), false);

  const named = ensureChinaMapName(charts[0]);
  assert.equal((named.series[0] as Record<string, unknown>).map, CHINA_MAP_NAME);
});

test('SPA-30r 省份全称/简称归一，地图数据对齐 GeoJSON 简称', () => {
  assert.equal(toProvinceShortName('内蒙古自治区'), '内蒙古');
  assert.equal(toProvinceShortName('广西壮族自治区'), '广西');
  assert.equal(normalizeProvinceName('北京市'), '北京');
  assert.equal(normalizeProvinceName('香港特别行政区'), '香港');
  assert.equal(normalizeProvinceName('甘肃'), '甘肃');

  const option = normalizeMapOption({
    series: [
      {
        type: 'map',
        data: [
          { name: '广东省', value: 12 },
          { name: '上海', value: 2 }
        ]
      }
    ]
  });
  const data = (option.series[0] as Record<string, unknown>).data as Array<Record<string, unknown>>;
  assert.deepEqual(
    data.map(item => item.name),
    ['广东', '上海']
  );
});

/* ---------------- SPA-34r Cron 编辑器 ---------------- */

test('SPA-34r 星期英文缩写提交前归一为数字', () => {
  assert.equal(normalizeCronWeek('0 0 9 ? * MON'), '0 0 9 ? * 1');
  assert.equal(normalizeCronWeek('0 0 9 ? * MON-FRI'), '0 0 9 ? * 1-5');
  // 非周字段里的字母保持原样
  assert.equal(normalizeCronWeek('0 0 9 * * SUN'), '0 0 9 * * 0');
});

test('SPA-34r 段数不足给出提示依据，补齐后再判定完整', () => {
  assert.equal(cronSegmentCount('0 0 9 * *'), 5);
  assert.equal(isCompleteCron('0 0 9 * *'), false);
  assert.deepEqual(splitCron('0 0 9 * *'), ['0', '0', '9', '*', '*', '*']);
  assert.equal(isCompleteCron('0 0 9 * * *'), true);
  assert.equal(joinCron(['0', '0', '9', '?', '*', 'mon']), '0 0 9 ? * 1');
});

test('SPA-34r 人话预览覆盖通配、步进、区间与星期', () => {
  assert.deepEqual(describeCronSegment('minute', '*'), { key: 'cron.everyUnit', params: { unit: 'cron.unit.minute' } });
  assert.deepEqual(describeCronSegment('minute', '*/5'), {
    key: 'cron.everyStep',
    params: { step: '5', unit: 'cron.unit.minute' }
  });
  assert.deepEqual(describeCronSegment('week', '1-5'), {
    key: 'cron.rangeUnit',
    params: { from: 'cron.weekMon', to: 'cron.weekFri', unit: 'cron.unit.week' }
  });

  const parts = describeCron('0 0 9 ? * MON-FRI');
  assert.equal(parts.length, 6);
  assert.deepEqual(describeCron('0 0 9 * *'), [], '段数不足时没有人话预览');
});

test('SPA-34r 未知星期缩写原样保留，不静默丢弃', () => {
  assert.equal(normalizeCronWeek('0 0 9 ? * XYZ'), '0 0 9 ? * XYZ');
});

/* ---------------- SPA-49r 权限整菜单快捷操作 ---------------- */

const FLAGS = [
  { value: 1, name: 'View' },
  { value: 2, name: 'Add' },
  { value: 4, name: 'Edit' },
  { value: 8, name: 'Delete' }
];

test('SPA-49r 全部/只读/清空三种批量操作', () => {
  assert.equal(applyPermissionBatch(0, FLAGS, 'all'), 15);
  assert.equal(applyPermissionBatch(15, FLAGS, 'read'), 1);
  assert.equal(applyPermissionBatch(15, FLAGS, 'none'), 0);
});

test('SPA-49r 受限时只能改动自己拥有的权限位', () => {
  const all = [1, 2, 4, 8];
  const viewOnly = [1];
  const viewAdd = [1, 2];

  // 自己只有查看位：批量全部也只给查看（不会额外获得其它位）
  assert.equal(applyPermissionBatch(1, FLAGS, 'all', viewOnly), 1);
  // 拥有添加位时批量全部会补上添加
  assert.equal(applyPermissionBatch(0, FLAGS, 'all', viewAdd), 3, '拥有添加位时补上添加');
  // 清空会收回自己拥有的位（含查看）
  assert.equal(applyPermissionBatch(1, FLAGS, 'none', viewOnly), 0);
  // 受限时只读会把无权改动的添加位一并清掉（仅自己拥有的位可改动，其余保持原值）
  assert.equal(applyPermissionBatch(3, FLAGS, 'read', viewAdd), 1);
  // 拥有全部位时清空可真正清空
  assert.equal(applyPermissionBatch(3, FLAGS, 'none', all), 0);
  // 「自己拥有的位」来自 flags（受限时后端已过滤），全部开放时即全部可授权位
  assert.deepEqual(resolveOwnedFlags(FLAGS), [1, 2, 4, 8]);
  assert.deepEqual(
    resolveOwnedFlags(FLAGS.filter(flag => flag.value === 1)),
    [1]
  );
});

test('SPA-49r 目标角色某菜单 granted=0 时，受限管理员仍可授予自己拥有的位', () => {
  // 真实响应：受限时 flags 已过滤为自己拥有的位；目标角色该菜单 granted 为 0
  // （RolePermissionRow 只保留 id/name/displayName/depth/flags，granted 只在树上）
  const rows: RolePermissionRow[] = [
    { id: 10, name: 'Tenant', displayName: 'Tenant', depth: 0, flags: FLAGS }
  ];
  const map = new Map<number, number>(); // 目标角色当前一个位都没授

  const owned = collectOwnedFlags(rows);
  assert.deepEqual(owned.get(10), [1, 2, 4, 8], 'owned 来自 flags，而不是目标角色的 grants');

  // 受限 + 授予全部：必须真的授出，而不是因为 granted=0 被算成“无可操作位”而拒绝
  const granted = applyPermissionBatchToMap(map, rows, 'all', owned);
  assert.equal(granted.get(10), 15);

  // 受限 + 只读：授出查看位
  const readOnly = applyPermissionBatchToMap(map, rows, 'read', owned);
  assert.equal(readOnly.get(10), 1);
});

test('SPA-49r readRestricted 兼容两种响应包装', () => {
  assert.equal(readRestricted({ restricted: true }), true);
  assert.equal(readRestricted({ data: { restricted: true } }), true);
  assert.equal(readRestricted({ restricted: false }), false);
  assert.equal(readRestricted(null), false);
});

test('SPA-49r 批量操作应用到整棵树', () => {
  const rows: RolePermissionRow[] = [
    { id: 1, name: 'User', displayName: 'User', depth: 0, flags: FLAGS },
    { id: 2, name: 'Role', displayName: 'Role', depth: 0, flags: FLAGS }
  ];
  const map = new Map<number, number>([
    [1, 15],
    [2, 3]
  ]);

  const readOnly = applyPermissionBatchToMap(map, rows, 'read');
  assert.equal(readOnly.get(1), 1);
  assert.equal(readOnly.get(2), 1);

  const owned = collectOwnedFlags(rows);
  assert.deepEqual(owned.get(2), [1, 2, 4, 8]);
  assert.equal(owned.get(1)?.length, 4);
  // 受限时只读：没有所有权的位按原值保留，可改动的位收敛为查看
  const restricted = applyPermissionBatchToMap(map, rows, 'read', owned);
  assert.equal(restricted.get(2), 1);
});

/* ---------------- SPA-63r 查询参数预填 ---------------- */

test('SPA-63r tenantId 查询参数预填到租户字段', () => {
  assert.equal(resolveQueryPrefillKey(['TenantId', 'UserId'], {}, 'tenantid'), 'TenantId');
  // 映射键匹配：TenantName 的 mapField=TenantId
  assert.equal(resolveQueryPrefillKey(['TenantName'], { TenantName: 'TenantId' }, 'tenantId'), 'TenantName');

  const values = buildQueryPrefill({ tenantId: '2', userId: '5', page: '1', from: '/Admin/Tenant' }, ['TenantId']);
  assert.deepEqual(values, { TenantId: '2' });
});

test('SPA-63r 映射键收集与数组参数取首个', () => {
  const mapKeys = collectFieldMapKeys([
    { name: 'TenantName', mapField: 'TenantId' },
    { name: 'UserId', mapProvider: { entity: 'User', key: 'Id' } },
    { name: 'Remark' }
  ]);
  assert.equal(mapKeys.TenantName, 'TenantId');
  assert.equal(mapKeys.UserId, 'Id');
  assert.equal(mapKeys.Remark, undefined);

  assert.deepEqual(buildQueryPrefill({ tenantId: ['7', '8'] }, ['TenantId']), { TenantId: '7' });
});

/* ---------------- SPA-66r 按用途设计页面 ---------------- */

test('SPA-66r 识别审计日志页面与列用途', () => {
  assert.equal(isAuditLogPage('/Admin/Log'), true);
  assert.equal(isAuditLogPage('/admin/log/'), true);
  assert.equal(isAuditLogPage('/Admin/User'), false);

  assert.equal(auditColumnRole('Success'), 'conclusion');
  assert.equal(auditColumnRole('Remark'), 'detail');
  assert.equal(auditColumnRole('CreateTime'), 'time');
  assert.equal(auditColumnRole('TraceId'), 'other');
});

test('SPA-66r 审计页结论/详情列在未声明时补兜底宽度', () => {
  assert.deepEqual(resolvePurposeColumnRange({ name: 'Remark' }, true), { minWidth: 320, maxWidth: 640 });
  assert.deepEqual(resolvePurposeColumnRange({ name: 'Success' }, true), { minWidth: 90, maxWidth: 120 });
  // 非审计页不补宽度
  assert.equal(resolvePurposeColumnRange({ name: 'Remark' }, false), undefined);
  // 显式声明优先
  assert.deepEqual(resolvePurposeColumnRange({ name: 'Remark', minWidth: 200, columnMaxWidth: 300 }, true), {
    minWidth: 200,
    maxWidth: 300
  });

  assert.deepEqual(auditColumnClasses('Success', true), ['entity-list__col-conclusion']);
  assert.deepEqual(auditColumnClasses('TraceId', true), []);
  assert.deepEqual(auditColumnClasses('Success', false), []);
});
