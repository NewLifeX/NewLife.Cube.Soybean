/**
 * 树形列表行集重组。
 *
 * 魔方树形实体控制器（EntityTreeController）返回扁平行集，前端按父字段重建树，
 * 交给表格的 children 机制渲染。父字段自动识别常见命名，支持环状数据回退与键类型不一致。
 */

import { getFieldValue, hasField } from './field-lookup';

/** 树节点（在原始行上附加 children） */
export type TreeRow = Record<string, unknown>;

/** 默认父字段候选（大小写混排，覆盖 XCode/Cube 历史实体命名） */
export const TREE_PARENT_KEYS = ['parentID', 'parentId', 'ParentID', 'ParentId', 'parent', 'Parent', 'pid', 'Pid'];

/** 取行值：先精确匹配字段，找不到再忽略大小写匹配 */
export function treeRowValue(row: Record<string, unknown>, name: string): unknown {
  return getFieldValue(row, name);
}

/**
 * 识别行集中真实存在的父字段
 *
 * @param rows 扁平行集
 * @returns 父字段名；没有可用父字段时返回空串
 */
export function detectParentField(rows: Record<string, unknown>[]): string {
  const hasOwn = (row: Record<string, unknown>, key: string) => Object.hasOwn(row, key);

  // 先找候选名精确存在的键，找不到再忽略大小写匹配
  const exact = TREE_PARENT_KEYS.find(key => rows.some(row => hasOwn(row, key)));
  return exact ?? TREE_PARENT_KEYS.find(key => rows.some(row => hasField(row, key))) ?? '';
}

/** 兼容 null/undefined/空串的编键 */
function keyOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * 把扁平列表按父字段组装成树
 *
 * - 找不到父节点的行按根节点处理，保持同层原顺序；
 * - 自引用与环状数据会断开成根，不丢行、不递归溢出；
 * - 入参行对象会被复制，不修改原始数据。
 *
 * @param rows 扁平行集
 * @param pkField 主键字段名
 * @param parentField 父字段名；缺省自动识别
 * @returns 根节点数组；无父字段时原样返回
 */
export function buildTreeRows(rows: Record<string, unknown>[], pkField = 'id', parentField?: string): TreeRow[] {
  if (!rows.length) return [];

  const parentKey = parentField === undefined ? detectParentField(rows) : parentField;
  if (!parentKey || !rows.some(row => hasField(row, parentKey))) return rows;

  const idOf = (row: Record<string, unknown>) => keyOf(treeRowValue(row, pkField));
  const nodes = new Map<string, TreeRow>();
  const parentOf = new Map<string, string>();

  for (const row of rows) {
    const id = idOf(row);
    if (!id) continue;
    nodes.set(id, { ...row });
    const raw = treeRowValue(row, parentKey);
    const parentId = keyOf(raw);
    parentOf.set(id, parentId === '0' || parentId === id ? '' : parentId);
  }

  // 断开环：沿父链回溯，回到起点或命中已访问节点时把当前节点提为根
  for (const id of nodes.keys()) {
    const seen = new Set<string>([id]);
    let cursor = parentOf.get(id) ?? '';
    while (cursor) {
      if (seen.has(cursor)) {
        parentOf.set(id, '');
        break;
      }
      seen.add(cursor);
      cursor = parentOf.get(cursor) ?? '';
    }
  }

  const roots: TreeRow[] = [];
  for (const row of nodes.values()) {
    const id = idOf(row);
    const parentId = parentOf.get(id) ?? '';
    const parent = parentId ? nodes.get(parentId) : undefined;
    if (!parent) {
      roots.push(row);
      continue;
    }
    const children = (treeRowValue(parent, 'children') as TreeRow[] | undefined) ?? [];
    children.push(row);
    parent.children = children;
  }

  // 按原始行顺序输出根，保证同层顺序稳定；子节点由根的 children 递归承载
  const rootSet = new Set(roots);
  const ordered: TreeRow[] = [];
  const seenRoots = new Set<TreeRow>();
  for (const row of rows) {
    const node = nodes.get(idOf(row));
    if (node && rootSet.has(node) && !seenRoots.has(node)) {
      seenRoots.add(node);
      ordered.push(node);
    }
  }
  for (const row of roots) {
    if (!seenRoots.has(row)) ordered.push(row);
  }

  return ordered;
}

/**
 * 拍平树行（深度优先），用于导出当前可见顺序
 *
 * @param rows 树行
 * @param depth 起始深度
 * @returns 带 depth 的行列表
 */
export function flattenTreeRows(rows: TreeRow[], depth = 0): Array<Record<string, unknown> & { depth: number }> {
  const result: Array<Record<string, unknown> & { depth: number }> = [];
  const visited = new Set<TreeRow>();

  const walk = (list: TreeRow[], level: number) => {
    for (const row of list) {
      if (visited.has(row)) continue;
      visited.add(row);
      result.push({ ...row, depth: level });
      const children = treeRowValue(row, 'children') as TreeRow[] | undefined;
      if (children?.length) walk(children, level + 1);
    }
  };

  walk(rows, depth);
  return result;
}