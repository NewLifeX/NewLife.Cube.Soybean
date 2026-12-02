/**
 * 数据库管理页数据结构与归一化。
 *
 * 上游 `@newlifex/cube` 尚未导出数据库管理页辅助，先在本仓库保留；
 * 上游提供后可删除本文件并改回共享包。
 */
import { getFieldValue } from './field-lookup';

/** 数据库条目 */
export interface DbItemView {
  name: string;
  type: string;
  version: string;
  driver: string;
  driverVersion: string;
  entities: number;
  tables: number;
  backups: number;
}

/** 列结构 */
export interface DbColumnView {
  name: string;
  columnName: string;
  displayName: string;
  type: string;
  length: number;
  precision: number;
  scale: number;
  primaryKey: boolean;
  identity: boolean;
  nullable: boolean;
  unique: boolean;
  description: string;
}

/** 表/实体结构 */
export interface DbSchemaTableView {
  name: string;
  tableName: string;
  displayName: string;
  count: number;
  columns: DbColumnView[];
}

/** 模型差异条目 */
export interface DbDiffView {
  name: string;
  tableName: string;
  displayName: string;
  hasEntityModel: boolean;
  extraColumns: string[];
  xmlFragment: string;
}

/** 解包 ApiResponse/裸数组，统一成数组；兼容 FastJson 序列化为 { "0": {...}, ... } 的列表 */
function toArray(payload: unknown): Record<string, unknown>[] {
  const unwrap = (value: unknown): Record<string, unknown>[] => {
    if (Array.isArray(value)) return value as Record<string, unknown>[];
    if (!value || typeof value !== 'object') return [];
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 0) return [];
    // 仅接受纯数字键的对象，避免把普通对象误当列表
    if (keys.every((k) => /^\d+$/.test(k))) {
      return keys
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => (value as Record<string, unknown>)[k])
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
    }
    return [];
  };

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const direct = unwrap(payload);
    if (direct.length > 0) return direct;
    return unwrap(getFieldValue(payload, 'data'));
  }
  return unwrap(payload);
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const bool = (v: unknown) => v === true || v === 'true' || v === 1;

/** 归一化数据库列表 */
export function normalizeDbList(payload: unknown): DbItemView[] {
  return toArray(payload).map((e) => ({
    name: str(getFieldValue(e, 'name')),
    type: str(getFieldValue(e, 'type')),
    version: str(getFieldValue(e, 'version')),
    driver: str(getFieldValue(e, 'driver')),
    driverVersion: str(getFieldValue(e, 'driverVersion')),
    entities: num(getFieldValue(e, 'entities')),
    tables: num(getFieldValue(e, 'tables')),
    backups: num(getFieldValue(e, 'backups')),
  }));
}

/** 归一化表/实体结构列表 */
export function normalizeSchemaList(payload: unknown): DbSchemaTableView[] {
  return toArray(payload).map((e) => {
    const rawColumns = getFieldValue(e, 'columns');
    const columns = Array.isArray(rawColumns) ? (rawColumns as Record<string, unknown>[]) : [];
    return {
      name: str(getFieldValue(e, 'name')),
      tableName: str(getFieldValue(e, 'tableName')),
      displayName: str(getFieldValue(e, 'displayName')),
      count: num(getFieldValue(e, 'count')),
      columns: columns.map((c) => ({
        name: str(getFieldValue(c, 'name')),
        columnName: str(getFieldValue(c, 'columnName')),
        displayName: str(getFieldValue(c, 'displayName')),
        type: str(getFieldValue(c, 'type')),
        length: num(getFieldValue(c, 'length')),
        precision: num(getFieldValue(c, 'precision')),
        scale: num(getFieldValue(c, 'scale')),
        primaryKey: bool(getFieldValue(c, 'primaryKey')),
        identity: bool(getFieldValue(c, 'identity')),
        nullable: bool(getFieldValue(c, 'nullable')),
        unique: bool(getFieldValue(c, 'unique')),
        description: str(getFieldValue(c, 'description')),
      })),
    };
  });
}

/** 归一化模型差异列表 */
export function normalizeDiffList(payload: unknown): DbDiffView[] {
  return toArray(payload).map((e) => {
    const rawColumns = getFieldValue(e, 'extraColumns');
    return {
      name: str(getFieldValue(e, 'name')),
      tableName: str(getFieldValue(e, 'tableName')),
      displayName: str(getFieldValue(e, 'displayName')),
      hasEntityModel: bool(getFieldValue(e, 'hasEntityModel')),
      extraColumns: Array.isArray(rawColumns) ? (rawColumns as unknown[]).map(str) : [],
      xmlFragment: str(getFieldValue(e, 'xmlFragment')),
    };
  });
}

/** 列键标识：自增 > 主键 > 唯一索引 */
export function columnFlag(col: Pick<DbColumnView, 'identity' | 'primaryKey' | 'unique'>): string {
  if (col.identity) return 'AI';
  if (col.primaryKey) return 'PK';
  if (col.unique) return 'UQ';
  return '';
}

/** 精度展示：仅有精度或小数位时输出 `(precision, scale)` */
export function precisionText(col: Pick<DbColumnView, 'precision' | 'scale'>): string {
  return col.precision > 0 || col.scale > 0 ? `(${col.precision}, ${col.scale})` : '';
}
