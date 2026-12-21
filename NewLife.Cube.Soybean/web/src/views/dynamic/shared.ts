import dayjs from 'dayjs';
import type { DataField, FieldMapping } from '@newlifex/cube';
import { resolveUrl } from '@newlifex/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { readMapProvider } from '@/shared/map-provider';
import { formatByItemType, formatInteger, isMinDate } from '@/shared/number-format';
import type { SearchKind } from '@/shared/query';

export { buildTreeRows } from '@/shared/tree-data';

/** 行数据取值：先精确匹配字段，找不到再忽略大小写匹配（服务端可能调整返回字段大小写） */
export function getRowValue(row: Record<string, unknown>, name: string) {
  return getFieldValue(row, name);
}

function isDateField(field: DataField) {
  const typeName = (field.typeName || '').toLowerCase();
  return typeName === 'datetime' || typeName === 'date' || typeName === 'datetimeoffset';
}

/** 富文本摘要：去标签 + 常见实体还原，列表单元格按纯文本展示，避免注入 */
function htmlToText(value: unknown) {
  return String(value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

const INTEGER_TYPES = ['int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte'];

/** 单元格展示文本 */
export function formatCell(field: DataField, row: Record<string, unknown>) {
  const value = getRowValue(row, field.name);
  if (value === null || value === undefined || value === '') return '';

  // ItemType 专属格式：percent/money/decimal/TimeSpan/Time/GMK
  const itemText = formatByItemType(value, field);
  if (itemText !== null) return itemText;

  const itemType = (field.itemType || '').toLowerCase();
  if (itemType === 'html' || itemType === 'richtext') return htmlToText(value);

  if (typeof value === 'boolean') return value ? '是' : '否';

  // 整数列居右展示时带千分位，便于比较大小；主键保持简洁
  const typeName = (field.typeName || '').toLowerCase();
  if (!field.primaryKey && INTEGER_TYPES.includes(typeName)) return formatInteger(value);

  if (isDateField(field)) {
    // 后端 DateTime.MinValue 表示未填写，列表留空
    if (isMinDate(value)) return '';
    const text = String(value);
    // 后端 GetValue 可能下发仅含时间的展示值（如审计日志今天只显示 HH:mm:ss），无法解析时原样展示
    const date = dayjs(text);
    if (!date.isValid()) return text;

    const itemType = (field.itemType || '').toLowerCase();
    const isDateOnly = itemType === 'date' || /(date|day)$/i.test(field.name);
    return date.format(isDateOnly ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss');
  }

  // 有数据字典时按字典翻译（值键大小写不敏感）
  if (field.dataSource) {
    const key = Object.keys(field.dataSource).find(item => item.toLowerCase() === String(value).toLowerCase());
    if (key !== undefined) return field.dataSource[key];
  }

  if (Array.isArray(value)) return value.join(', ');

  return String(value);
}

/** 链接列地址（支持 {Id} 等占位符），无 url 时返回空串 */
export function getCellLink(field: DataField, row: Record<string, unknown>) {
  if (!field.url || !linkTemplateHasValue(field.url, row)) return '';
  return resolveUrl(field.url, row);
}

/** 链接 URL 模板中的 {字段} 是否都有行值；没有占位符视为有效（空 TraceId 不生成星尘坏链接） */
export function linkTemplateHasValue(template: string, row: Record<string, unknown>): boolean {
  return Array.from(template.matchAll(/\{(\w+)\}/g), (match) => match[1]).every((key) => {
    const value = getFieldValue(row, key);
    return value !== undefined && value !== null && value !== '';
  });
}

/** 图片地址：仅当值像图片地址（URL / 站点绝对路径 / data:image / 图片扩展名）时返回，否则返回空串 */
export function resolveImageSrc(value: unknown) {
  if (typeof value !== 'string') return '';
  const src = value.trim();
  if (!src) return '';
  const isUrlLike =
    /^(https?:\/\/|\/|data:image\/)/i.test(src) || /\.(png|jpe?g|gif|webp|svg|bmp|ico)(\?.*)?$/i.test(src);
  return isUrlLike ? src : '';
}

/** 搜索控件类型（沿用查询参数模块的单一事实源） */
export type { SearchKind };

export interface SearchControl {
  field: DataField;
  kind: SearchKind;
  /** 起始参数名 */
  key: string;
  /** 结束参数名（区间） */
  endKey?: string;
}

const NUMBER_TYPES = ['int32', 'int64', 'int16', 'byte', 'decimal', 'double', 'single', 'float'];

function isNumberType(typeName: string) {
  return NUMBER_TYPES.includes(typeName);
}

function isDateType(typeName: string) {
  return typeName === 'datetime' || typeName === 'datetimeoffset' || typeName === 'date';
}

/** 字段是否多选：显式 multiple，或 ItemType 含 multiple */
export function isMultiField(field: DataField) {
  const itemType = (field.itemType || '').toLowerCase();
  return field.multiple === true || itemType.includes('multipleselect') || itemType.includes('multiselect');
}

/** 纯数值的 CLR 类型名（小写） */
const NUMERIC_TYPE_NAMES = new Set([
  'int16',
  'int32',
  'int64',
  'uint16',
  'uint32',
  'uint64',
  'byte',
  'sbyte',
  'decimal',
  'double',
  'single',
  'float'
]);

/**
 * 搜索字段提交到后端的参数名。
 *
 * 新版 /meta 下发 `queryName`（小驼峰，且可避开保留参数）；缺失时退回字段名。
 */
export function searchQueryKey(field: DataField): string {
  const name = field.name || '';
  return String(field.queryName || '').trim() || name;
}

/**
 * 根据字段元数据推断搜索控件
 *
 * 判定顺序对齐《皮肤功能清单》§3.11：`lovCode`/`dataSource` 优先于 CLR 类型，
 * 有数据源的整型字段必须渲染下拉，不能落成数字输入/数值区间。
 */
export function buildSearchControl(field: DataField): SearchControl {
  const name = field.name || '';
  const queryKey = searchQueryKey(field);
  const typeName = (field.typeName || '').toLowerCase();
  const itemType = (field.itemType || '').toLowerCase();
  const endKey = field.end || `${queryKey}End`;

  if (field.kind === 'range') {
    if (isDateType(typeName)) {
      const dateOnly = typeName === 'date' || itemType === 'date' || /(date|day)$/i.test(name);
      return { field, kind: dateOnly ? 'dateRange' : 'datetimeRange', key: queryKey, endKey };
    }
    if (typeName === 'timespan' || itemType.includes('timespan'))
      return { field, kind: 'timeSpanRange', key: queryKey, endKey };
    if (isNumberType(typeName)) return { field, kind: 'numberRange', key: queryKey, endKey };
    // 无数据源的纯数值列：区间查询对运维无意义，关联键也不是（SPA-20r），直接不渲染该搜索项
    if (NUMERIC_TYPE_NAMES.has(typeName)) return { field, kind: 'hidden', key: queryKey };
    return { field, kind: 'range', key: queryKey, endKey };
  }

  if (field.kind === 'keyword' || name === 'q' || name.toLowerCase() === 'q' || queryKey.toLowerCase() === 'q') {
    // 关键字按字段名提交（默认 q，日志等实体可能是 Q），与后端 Search 读取的键保持一致
    return { field, kind: 'keyword', key: queryKey || 'q' };
  }

  // 附件存在性：附件前缀 → 布尔开关
  if (itemType.startsWith('image') || itemType.startsWith('file')) {
    return { field, kind: 'fileExists', key: queryKey };
  }
  if (itemType.startsWith('area')) return { field, kind: 'area', key: queryKey };
  // 大基数关联（用户等）：远程模糊选择，提交关联编号
  if (itemType === 'user') return { field, kind: 'user', key: queryKey };

  if (typeName === 'boolean') return { field, kind: 'bool', key: queryKey };

  // 值集/数据字典优先于数值类型：有选项的字段一律下拉
  if (field.lovCode && !field.dataSource) {
    return { field, kind: isMultiField(field) ? 'lovMulti' : 'lov', key: queryKey };
  }
  if (field.dataSource) {
    return { field, kind: isMultiField(field) ? 'multiSelect' : 'select', key: queryKey };
  }
  if (itemType.includes('multipleselect')) return { field, kind: 'multiSelect', key: queryKey };
  if (itemType.includes('singleselect')) return { field, kind: 'select', key: queryKey };

  // 关联表映射（mapField + mapProvider）：无数据源的大基数关联改为远程模糊选择，提交关联键（SPA-20r）
  if (readMapProvider(field as unknown as Record<string, unknown>)) {
    return { field, kind: 'map', key: queryKey };
  }

  if (isDateType(typeName)) {
    const dateOnly = typeName === 'date' || itemType === 'date' || /(date|day)$/i.test(name);
    return { field, kind: dateOnly ? 'date' : 'datetime', key: queryKey };
  }

  if (typeName === 'timespan' || itemType.includes('timespan')) return { field, kind: 'number', key: queryKey };

  // 无数据源、无映射的纯数值列：单值区间对运维无意义，按 SPA-20r 约定不渲染该搜索项
  if (isNumberType(typeName)) return { field, kind: 'hidden', key: queryKey };

  return { field, kind: 'text', key: queryKey };
}

export interface SearchValues {
  [key: string]: unknown;
}

/** 收集搜索参数，剔除空值（不拆分区间，区间拆分由搜索控件定义驱动） */
export function buildSearchParams(values: SearchValues) {
  const params: Record<string, unknown> = {};

  Object.entries(values).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return;
    if (Array.isArray(value)) {
      if (!value.length) return;
      params[key] = value;
      return;
    }
    params[key] = value;
  });

  return params;
}

/** 字典值转换为后端可识别的标量 */
export function dictValueOf(key: string) {
  return /^-?\d+$/.test(key) ? Number(key) : key;
}

/** 字段排序是否允许（虚拟列与链接列不参与后端排序） */
export function canSort(field: FieldMapping) {
  return !field.field.virtual && !field.field.url;
}

/** 列表里“启用/停用”开关对应的字段名（只认 Enable，其它布尔列不给开关语义） */
const ENABLE_FIELD = 'enable';

/** 字段是否启用列（只认 Enable，大小写不敏感） */
export function isEnableField(field: DataField): boolean {
  return (field.name || '').toLowerCase() === ENABLE_FIELD;
}

/** 布尔字段能否在列表行内切换：有编辑权限、页面可写、非虚拟/只读列 */
export function isSwitchableBooleanField(field: DataField, canEdit: boolean, readOnly: boolean): boolean {
  return (
    canEdit &&
    !readOnly &&
    (field.typeName || '').toLowerCase() === 'boolean' &&
    field.virtual !== true &&
    field.readOnly !== true
  );
}

/**
 * 行内开关的部分更新载荷
 *
 * 后端 Update 是部分更新（只覆盖请求 JSON 顶层字段），所以只提交主键 + 本字段，
 * 不必先取详情再整实体回写。主键字段名冲突时以主键为准。
 */
export function buildFieldTogglePayload(keyName: string, key: string, fieldName: string, value: boolean) {
  const payload: Record<string, unknown> = { [keyName]: key };
  if (fieldName && fieldName !== keyName) payload[fieldName] = value;
  return payload;
}

/** 批量启停的 keys：后端按逗号串解析，数组会被当成单个值忽略 */
export function joinBatchKeys(keys: unknown[]) {
  return keys.map(String).join(',');
}

/** JSON 字段判定 */
export function isJsonField(field: DataField): boolean {
  return (field.itemType ?? '').trim().toLowerCase() === 'json';
}

/** 格式化 JSON 文本用于只读详情；非法原文原样返回 */
export function formatJsonText(value: unknown, indent = 2): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  if (!text.trim()) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, Math.max(0, indent)) ?? text;
  } catch {
    return text;
  }
}
