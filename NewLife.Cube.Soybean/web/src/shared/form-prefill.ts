/**
 * 新增表单的查询参数预填（对齐《皮肤功能清单》SPA-63r）。
 *
 * 典型场景：租户列表行「成员」进入成员管理，再从成员页「新增」租户关系时，
 * URL 上的 `tenantId` 要落到表单的租户选择框，避免用户手填编号。
 *
 * 纯函数，便于单元测试。
 */
import { getFieldValue } from './field-lookup';

/** 不参与预填的查询参数：分页、排序、关键字与路由动作 */
const RESERVED_QUERY_KEYS = new Set([
  'id',
  'q',
  'sort',
  'desc',
  'pageindex',
  'pagesize',
  'page',
  'size',
  'action',
  'tab',
  'from',
  'redirect'
]);

/**
 * 在表单字段里查找与查询参数对应的字段名。
 *
 * 先精确匹配（忽略大小写），再匹配映射键：`TenantName` 的 `mapField=TenantId`
 * 也可以被 `tenantId` 预填（关联下拉实际提交的是关联键）。
 *
 * @param fieldNames 表单字段名
 * @param mapKeys 字段名 → 映射键（`field.mapField`）
 * @param queryKey 查询参数名
 * @returns 命中的字段名；无匹配返回 undefined
 */
export function resolveQueryPrefillKey(
  fieldNames: string[],
  mapKeys: Record<string, string | undefined>,
  queryKey: string
): string | undefined {
  const target = queryKey.trim().toLowerCase();
  if (!target) return undefined;

  for (const name of fieldNames) {
    if (name.toLowerCase() === target) return name;
  }
  for (const name of fieldNames) {
    const mapKey = mapKeys[name];
    if (mapKey && mapKey.toLowerCase() === target) return name;
  }
  return undefined;
}

/**
 * 从查询参数生成本地表单初始值。
 *
 * 只保留表单里真实存在的字段，避免把任意 URL 参数写进模型（后端会拒绝未知字段）。
 *
 * @param query 路由查询参数
 * @param fieldNames 表单字段名
 * @param mapKeys 字段名 → 映射键
 * @returns 预填值（字段名 → 值）；无预填时返回空对象
 */
export function buildQueryPrefill(
  query: Record<string, unknown> | null | undefined,
  fieldNames: string[],
  mapKeys: Record<string, string | undefined> = {}
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!query) return result;

  for (const [rawKey, rawValue] of Object.entries(query)) {
    const key = RESERVED_QUERY_KEYS.has(rawKey.toLowerCase())
      ? undefined
      : resolveQueryPrefillKey(fieldNames, mapKeys, rawKey);
    // 路由参数可能是数组（`?a=1&a=2`），取第一个
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
    const blank = rawValue === undefined || rawValue === null || rawValue === '';
    if (key && !blank && value !== undefined && value !== null && value !== '') result[key] = value;
  }

  return result;
}

/**
 * 从字段列表收集映射键：`field.mapField` 优先，其次后端单独下发的 `mapProvider.key`。
 *
 * @param fields 表单字段
 * @returns 字段名 → 映射键
 */
export function collectFieldMapKeys(fields: Array<Record<string, unknown>>): Record<string, string | undefined> {
  const result: Record<string, string | undefined> = {};
  for (const field of fields ?? []) {
    const name = String(getFieldValue(field, 'name') ?? '');
    const mapField = String(getFieldValue(field, 'mapField') ?? '').trim();
    const providerKey = String(getFieldValue(getFieldValue(field, 'mapProvider'), 'key') ?? '').trim();
    const mapKey = name ? mapField || providerKey : '';
    if (mapKey) result[name] = mapKey;
  }
  return result;
}
