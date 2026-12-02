import dayjs from 'dayjs';
import type { DataField } from '@newlifex/cube';
import type { FieldMapping } from '@newlifex/cube';
import { resolveUrl } from '@newlifex/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { formatByItemType, isMinDate } from '@/shared/number-format';

export { buildTreeRows } from '@/shared/tree-data';

/** 行数据取值：先精确匹配字段，找不到再忽略大小写匹配（服务端可能调整返回字段大小写） */
export function getRowValue(row: Record<string, unknown>, name: string) {
  return getFieldValue(row, name);
}

function isDateField(field: DataField) {
  const typeName = (field.typeName || '').toLowerCase();
  return typeName === 'datetime' || typeName === 'date' || typeName === 'datetimeoffset';
}

/** 单元格展示文本 */
export function formatCell(field: DataField, row: Record<string, unknown>) {
  const value = getRowValue(row, field.name);
  if (value === null || value === undefined || value === '') return '';

  // ItemType 专属格式：percent/money/decimal/TimeSpan/Time/GMK
  const itemText = formatByItemType(value, field);
  if (itemText !== null) return itemText;

  if (typeof value === 'boolean') return value ? '是' : '否';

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
  if (!field.url) return '';
  return resolveUrl(field.url, row);
}

/** 图片地址：仅当值像图片地址（URL / 站点绝对路径 / data:image / 图片扩展名）时返回，否则返回空串 */
export function resolveImageSrc(value: unknown) {
  if (typeof value !== 'string') return '';
  const src = value.trim();
  if (!src) return '';
  const isUrlLike = /^(https?:\/\/|\/|data:image\/)/i.test(src) || /\.(png|jpe?g|gif|webp|svg|bmp|ico)(\?.*)?$/i.test(src);
  return isUrlLike ? src : '';
}

/** 搜索控件类型 */
export type SearchKind =
  | 'keyword'
  | 'range'
  | 'dateRange'
  | 'date'
  | 'datetime'
  | 'select'
  | 'lov'
  | 'area'
  | 'text'
  | 'number'
  | 'fileExists';

export interface SearchControl {
  field: DataField;
  kind: SearchKind;
  /** 起始参数名 */
  key: string;
  /** 结束参数名（区间） */
  endKey?: string;
}

/** 根据字段元数据推断搜索控件 */
export function buildSearchControl(field: DataField): SearchControl {
  if (field.kind === 'range') {
    return { field, kind: 'range', key: field.name, endKey: field.end || `${field.name}End` };
  }
  if (field.kind === 'keyword' || field.name === 'q' || field.name.toLowerCase() === 'q') {
    return { field, kind: 'keyword', key: 'q' };
  }

  const typeName = (field.typeName || '').toLowerCase();
  const itemType = (field.itemType || '').toLowerCase();

  // 附件存在性：附件前缀 → 布尔开关
  if (itemType.startsWith('image') || itemType.startsWith('file')) {
    return { field, kind: 'fileExists', key: field.name };
  }
  if (itemType.startsWith('area')) return { field, kind: 'area', key: field.name };

  if (typeName === 'datetime' || typeName === 'datetimeoffset' || typeName === 'date') {
    const dateOnly = typeName === 'date' || itemType === 'date' || /(date|day)$/i.test(field.name);
    return { field, kind: dateOnly ? 'date' : 'datetime', key: field.name };
  }

  if (typeName === 'boolean') return { field, kind: 'select', key: field.name };
  if (field.lovCode) return { field, kind: 'lov', key: field.name };
  if (field.dataSource) {
    return { field, kind: itemType.includes('multiple') && !itemType.includes('multipleSelect') ? 'lov' : 'select', key: field.name };
  }

  if (['int32', 'int64', 'int16', 'decimal', 'double', 'single', 'float'].includes(typeName)) {
    return { field, kind: 'number', key: field.name };
  }

  return { field, kind: 'text', key: field.name };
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
