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
  /** 用户设置的固定列（字段名 → left/right；缺省沿用元数据） */
  fixed?: Record<string, 'left' | 'right'>;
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
  return { ...prefs, order: [...prefs.order], hidden: [...hidden] };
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
  if (index < 0 || target < 0 || target >= order.length) return { ...prefs, order, hidden: [...prefs.hidden] };

  const next = [...order];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return { ...prefs, order: next, hidden: [...prefs.hidden] };
}

/**
 * 设置列固定方向
 *
 * @param prefs 当前偏好
 * @param name 字段名
 * @param fixed 固定方向；空串表示取消固定
 * @returns 新偏好（不修改入参）
 */
export function setColumnFixed(prefs: ColumnPrefs, name: string, fixed: '' | 'left' | 'right'): ColumnPrefs {
  const next = { ...(prefs.fixed ?? {}) };
  if (fixed) next[name] = fixed;
  else delete next[name];
  return { ...prefs, order: [...prefs.order], hidden: [...prefs.hidden], fixed: next };
}

/** 读取用户设置的固定方向（大小写不敏感） */
export function columnFixedOf(prefs: ColumnPrefs | null | undefined, name: string): 'left' | 'right' | undefined {
  const fixed = prefs?.fixed;
  if (!fixed) return undefined;
  const key = Object.keys(fixed).find(item => item.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : fixed[key];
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
    const fixed: Record<string, 'left' | 'right'> = {};
    if (value.fixed && typeof value.fixed === 'object') {
      Object.entries(value.fixed).forEach(([key, direction]) => {
        if (direction === 'left' || direction === 'right') fixed[key] = direction;
      });
    }
    const result: ColumnPrefs = {
      order: Array.isArray(value.order) ? value.order.filter(item => typeof item === 'string') : [],
      hidden: Array.isArray(value.hidden) ? value.hidden.filter(item => typeof item === 'string') : []
    };
    // 兼容旧偏好：没有固定列时不写出空对象
    if (Object.keys(fixed).length) result.fixed = fixed;
    return result;
  } catch {
    return emptyColumnPrefs();
  }
}

/** 序列化列偏好 */
export function serializeColumnPrefs(prefs: ColumnPrefs): string {
  const fixed = prefs.fixed ?? {};
  return Object.keys(fixed).length
    ? JSON.stringify({ order: prefs.order, hidden: prefs.hidden, fixed })
    : JSON.stringify({ order: prefs.order, hidden: prefs.hidden });
}
