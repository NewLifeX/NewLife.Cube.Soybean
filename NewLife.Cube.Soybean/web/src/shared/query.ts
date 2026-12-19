/**
 * 列表查询与链接辅助（零框架依赖，便于单元测试）。
 */
import { getFieldValue } from './field-lookup';

/**
 * 搜索控件类型
 *
 * 区间型（`range`/`dateRange`/`datetimeRange`/`numberRange`/`timeSpanRange`）统一拆成
 * 「起止两个参数」；布尔、枚举多选、数据源多选、LOV 与地区沿用单参数。
 */
export type SearchKind =
  | 'keyword'
  | 'range'
  | 'dateRange'
  | 'datetimeRange'
  | 'numberRange'
  | 'timeSpanRange'
  | 'date'
  | 'datetime'
  | 'bool'
  | 'select'
  | 'multiSelect'
  | 'lov'
  | 'lovMulti'
  | 'user'
  | 'map'
  | 'hidden'
  | 'area'
  | 'text'
  | 'number'
  | 'fileExists';

/** 区间型搜索控件：提交时拆成起止两个参数 */
export const SEARCH_RANGE_KINDS: readonly SearchKind[] = [
  'range',
  'dateRange',
  'datetimeRange',
  'numberRange',
  'timeSpanRange'
];

/** 是否区间型搜索控件 */
export function isRangeSearchKind(kind: SearchKind | undefined): boolean {
  return kind !== undefined && SEARCH_RANGE_KINDS.includes(kind);
}

/** 搜索控件描述 */
export interface SearchControlSpec {
  /** 字段名 */
  name: string;
  /** 显示名 */
  displayName?: string;
  /** 控件类型 */
  kind: SearchKind;
  /** 提交参数名（keyword 用字段名；range 为起始参数名） */
  key: string;
  /** 区间结束参数名 */
  endKey?: string;
  /** 下拉选项 */
  options?: Array<{ label: string; value: string | number | boolean }>;
  /** 是否多选 */
  multiple?: boolean;
  /** 是否必填参数（fileExists 等存在性条件） */
  value?: unknown;
}

/** 空值判定：null/undefined/空串/空数组 */
export function isBlankValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 收集搜索参数，剔除空值
 *
 * @param values 表单值（键为控件 key）
 * @param controls 控件定义；提供时按 kind 拆分区间参数
 * @returns 后端查询参数
 */
export function buildSearchParams(
  values: Record<string, unknown>,
  controls?: SearchControlSpec[]
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const byKey = new Map((controls ?? []).map(control => [control.key, control]));

  for (const [key, value] of Object.entries(values)) {
    if (isBlankValue(value)) continue;
    const control = byKey.get(key);

    if (control && isRangeSearchKind(control.kind)) {
      const list = Array.isArray(value) ? value : [value];
      const [start, end] = list;
      if (!isBlankValue(start)) params[control.key] = start;
      if (!isBlankValue(end) && control.endKey) params[control.endKey] = end;
      continue;
    }

    if (control?.kind === 'fileExists') {
      // 存在性条件是布尔开关：仅在为真时提交 1
      if (value === true || value === 1 || value === '1') params[control.key] = 1;
      continue;
    }

    // 布尔搜索统一提交 1/0，兼容后端 ToBoolean 与布尔模型绑定
    if (control?.kind === 'bool') {
      params[control.key] = value === true || value === 1 || value === '1' ? 1 : 0;
      continue;
    }

    // 多选（数据源/LOV）与其它数组统一提交逗号串，避免 qs 序列化成数组下标而被后端忽略
    if (Array.isArray(value)) {
      const list = value.filter(item => !isBlankValue(item));
      if (list.length) params[key] = list.map(String).join(',');
      continue;
    }

    params[key] = value;
  }

  return params;
}

/**
 * 把 URL 查询参数回填到搜索表单
 *
 * @param query 当前路由 query
 * @param controls 控件定义
 * @returns 搜索表单值
 */
export function mapUrlParamsToSearchValues(
  query: Record<string, unknown>,
  controls: SearchControlSpec[]
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const control of controls) {
    if (isRangeSearchKind(control.kind)) {
      // 查询参数大小写不固定（例如 ?userId 对应字段 UserId），统一按字段名忽略大小写取值
      const start = getFieldValue(query, control.key);
      const end = control.endKey ? getFieldValue(query, control.endKey) : undefined;
      if (!isBlankValue(start) || !isBlankValue(end)) values[control.key] = [start ?? '', end ?? ''];
      continue;
    }
    if (control.kind === 'fileExists') {
      const raw = getFieldValue(query, control.key);
      if (raw === 1 || raw === '1' || raw === true) values[control.key] = true;
      continue;
    }
    const value = getFieldValue(query, control.key);
    if (!isBlankValue(value)) values[control.key] = value;
  }
  return values;
}

/** 路由查询里不属于列表过滤条件的键 */
const LIST_QUERY_IGNORED_KEYS = new Set(['tab', 'from', '_query']);

/**
 * 取 URL 中可作为列表初始过滤条件的标量参数。
 *
 * - 仅保留字符串 / 数字等标量；数组只取第一个非空项；
 * - 忽略页内标签 `tab`、来源 `from` 与 AI 上下文 `_query` 这类非过滤参数；
 * - 不写 localStorage，刷新页面即通过 URL 恢复过滤条件。
 *
 * @param query 路由 query
 * @returns 作为列表 baseQuery 的过滤条件
 */
export function pickListQuery(query: Record<string, unknown> | null | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (LIST_QUERY_IGNORED_KEYS.has(key.toLowerCase())) continue;
    const raw = Array.isArray(value) ? value.find(item => !isBlankValue(item)) : value;
    if (raw === null || raw === undefined) continue;
    if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') continue;
    const text = String(raw).trim();
    if (text) result[key] = text;
  }
  return result;
}

/**
 * 解析行链接占位符
 *
 * 支持 `{字段}`（行数据，大小写不敏感）与 `{page:参数}`（保留当前查询上下文）。
 *
 * @param url 链接模板
 * @param row 行数据
 * @param query 当前页面查询参数
 * @returns 替换后的地址
 */
export function resolvePageUrl(url: string, row: Record<string, unknown>, query: Record<string, unknown> = {}): string {
  if (!url) return '';
  return url.replace(/\{([^}]+)\}/g, (match, token: string) => {
    const text = token.trim();
    if (text.toLowerCase().startsWith('page:')) {
      const name = text.slice(5).trim();
      const value = rowValue(query, name);
      return value === undefined || value === null ? '' : encodeURIComponent(String(value));
    }
    const value = rowValue(row, text);
    return value === undefined || value === null ? '' : encodeURIComponent(String(value));
  });
}

/** 取行值：先精确匹配字段，找不到再忽略大小写匹配 */
export function rowValue(row: Record<string, unknown> | null | undefined, name: string): unknown {
  return getFieldValue(row, name);
}

/**
 * 判断链接是否为同实体下钻（同路径且带 parentId/Id 数字参数）
 *
 * @param href 目标地址
 * @param type 当前实体接口前缀
 * @returns 下钻父级编号；非下钻返回空串
 */
export function drillParentId(href: string, type: string): string {
  const [path, query = ''] = href.split('?');
  if (path.replace(/\/+$/, '').toLowerCase() !== type.replace(/\/+$/, '').toLowerCase()) return '';
  const params = new URLSearchParams(query);
  const id = params.get('parentId') || params.get('Id') || params.get('id') || '';
  return /^\d+$/.test(id) && Number(id) > 0 ? id : '';
}

/**
 * 构造带 token 的下载地址（导出/附件）
 *
 * @param url 接口地址
 * @param token 访问令牌
 * @returns 可直接 window.open 的地址
 */
export function withAccessToken(url: string, token?: string | null): string {
  if (!token) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}access_token=${encodeURIComponent(token)}`;
}
