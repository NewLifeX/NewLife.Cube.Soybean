/**
 * 列表列偏好（顺序 + 显隐）的纯逻辑。
 *
 * 元数据 `list` 是全量可用列（`visible=false` 仅默认隐藏）；用户在列设置中的选择
 * 存在 localStorage，浏览器偏好覆盖元数据默认值，未配置的新字段沿用元数据默认。
 */

/** 列偏好 */
export interface ColumnPrefs {
  /** 用户调整后的列序（字段名，PascalCase） */
  order: string[];
  /** 用户显式隐藏的字段名 */
  hidden: string[];
}

/** 参与合并的最小列描述：支持扁平 name 或 FieldMapping 的嵌套 field.name */
export interface ColumnLike {
  /** 字段名（扁平列） */
  name?: string;
  /** 字段包装（FieldMapping） */
  field?: { name: string };
  /** 元数据默认是否可见 */
  visible?: boolean;
}

/** 取列名（扁平 name 优先，其次嵌套 field.name） */
export function columnName(column: ColumnLike): string {
  return column.name ?? column.field?.name ?? '';
}

/** 空偏好 */
export function emptyColumnPrefs(): ColumnPrefs {
  return { order: [], hidden: [] };
}

/**
 * 合并元数据与用户偏好
 *
 * 顺序：用户列序中出现的字段按用户顺序在前，其余字段保持元数据顺序追加；
 * 显隐：用户显式隐藏的字段隐藏，否则沿用元数据默认。
 *
 * @param fields 元数据全量列
 * @param prefs 用户偏好
 * @returns 合并后的列（含 visible）
 */
export function mergeColumnPrefs<T extends ColumnLike>(
  fields: T[],
  prefs: ColumnPrefs | null | undefined
): Array<T & { visible: boolean }> {
  const order = prefs?.order ?? [];
  const hidden = new Set((prefs?.hidden ?? []).map(name => name.toLowerCase()));
  const index = new Map(fields.map((field, i) => [columnName(field).toLowerCase(), i]));
  const ordered: T[] = [];
  const used = new Set<string>();

  for (const name of order) {
    const key = name.toLowerCase();
    const i = index.get(key);
    if (i === undefined || used.has(key)) continue;
    ordered.push(fields[i]);
    used.add(key);
  }
  for (const field of fields) {
    const key = columnName(field).toLowerCase();
    if (used.has(key)) continue;
    ordered.push(field);
  }

  return ordered.map(field => ({
    ...field,
    visible: hidden.has(columnName(field).toLowerCase()) ? false : field.visible !== false
  }));
}

/**
 * 设置列显隐
 *
 * @param prefs 当前偏好
 * @param name 字段名
 * @param visible 是否显示
 * @returns 新偏好（不修改入参）
 */
export function setColumnVisible(prefs: ColumnPrefs, name: string, visible: boolean): ColumnPrefs {
  const hidden = new Set(prefs.hidden.map(item => item.toLowerCase()));
  if (visible) hidden.delete(name.toLowerCase());
  else hidden.add(name.toLowerCase());
  return { order: [...prefs.order], hidden: [...hidden] };
}

/**
 * 移动列位置
 *
 * @param prefs 当前偏好
 * @param names 当前全部列名（用于把未显式排序的字段补进 order）
 * @param name 要移动的字段
 * @param delta 偏移，负数向前
 * @returns 新偏好
 */
export function moveColumn(prefs: ColumnPrefs, names: string[], name: string, delta: number): ColumnPrefs {
  const order = normalizeOrder(prefs.order, names);
  const index = order.findIndex(item => item.toLowerCase() === name.toLowerCase());
  const target = index + delta;
  if (index < 0 || target < 0 || target >= order.length) return { order, hidden: [...prefs.hidden] };

  const next = [...order];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return { order: next, hidden: [...prefs.hidden] };
}

/** 把元数据顺序补进用户列序，确保移动时位置稳定 */
export function normalizeOrder(order: string[], names: string[]): string[] {
  const used = new Set(order.map(name => name.toLowerCase()));
  return [...order, ...names.filter(name => !used.has(name.toLowerCase()))];
}

/** 解析 localStorage 中的列偏好，非法内容回退为空偏好 */
export function parseColumnPrefs(raw: string | null | undefined): ColumnPrefs {
  if (!raw) return emptyColumnPrefs();
  try {
    const value = JSON.parse(raw) as Partial<ColumnPrefs>;
    return {
      order: Array.isArray(value.order) ? value.order.filter(item => typeof item === 'string') : [],
      hidden: Array.isArray(value.hidden) ? value.hidden.filter(item => typeof item === 'string') : []
    };
  } catch {
    return emptyColumnPrefs();
  }
}

/** 序列化列偏好 */
export function serializeColumnPrefs(prefs: ColumnPrefs): string {
  return JSON.stringify({ order: prefs.order, hidden: prefs.hidden });
}
