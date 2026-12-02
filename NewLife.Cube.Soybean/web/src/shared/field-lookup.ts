/**
 * 后端字段取值辅助。
 *
 * 服务端可能调整返回字段的大小写，同一接口内不同大小写的同名字段含义相同，
 * 少数接口甚至会同时返回多个变体（如 `userid`/`userId`/`userID`）且值相同。
 * 取值统一按「精确匹配 → 常见 camelCase 变体 → 忽略大小写」查找；
 * 写回时用 {@link findFieldKey} 找到数据中的实际键，避免同一字段出现大小写双键。
 */
import { resolveExistingKey } from '@newlifex/cube';

const hasOwn = (row: object, key: string) => Object.hasOwn(row, key);

/**
 * 在数据行中查找字段的实际键名。
 *
 * @param row 数据行
 * @param name 期望字段名（大小写不限）
 * @returns 实际键名；字段不存在时返回 undefined
 */
export function findFieldKey(row: unknown, name: string): string | undefined {
  if (!row || typeof row !== 'object' || !name) return undefined;

  const source = row as Record<string, unknown>;
  if (hasOwn(source, name)) return name;

  // 共享包按「精确 → 仅小写首字母 → JSON camelCase → PascalCase → 忽略大小写」查找
  const actual = resolveExistingKey(name, source);
  return hasOwn(source, actual) ? actual : undefined;
}

/**
 * 读取数据行字段值（精确匹配优先，找不到再忽略大小写匹配）。
 *
 * @param row 数据行
 * @param name 期望字段名（大小写不限）
 * @returns 字段值；字段不存在时返回 undefined
 */
export function getFieldValue(row: unknown, name: string): unknown {
  const key = findFieldKey(row, name);
  return key === undefined ? undefined : (row as Record<string, unknown>)[key];
}

/**
 * 判断数据行是否包含指定字段（精确匹配优先，找不到再忽略大小写匹配）。
 *
 * @param row 数据行
 * @param name 期望字段名（大小写不限）
 * @returns 字段是否存在
 */
export function hasField(row: unknown, name: string): boolean {
  return findFieldKey(row, name) !== undefined;
}

/**
 * 只保留指定字段的一个键，删除其它仅大小写不同的重复键。
 *
 * 服务端少数接口会同时返回 `userid`/`userId`/`userID` 等变体；整行回写时若保留多份，
 * 模型绑定可能读到旧值。回写前用本函数保留当前要修改的键。
 *
 * @param row 数据行
 * @param name 要保留的字段名（大小写不限）
 * @returns 新的行对象；字段不存在时原样返回
 */
export function keepFieldKey<T extends Record<string, unknown>>(row: T, name: string): T {
  if (!row || typeof row !== 'object') return row;

  const key = findFieldKey(row, name);
  if (key === undefined) return row;

  const lower = key.toLowerCase();
  const result: Record<string, unknown> = {};
  for (const [k, value] of Object.entries(row)) {
    if (k !== key && k.toLowerCase() === lower) continue;
    result[k] = value;
  }
  return result as T;
}
