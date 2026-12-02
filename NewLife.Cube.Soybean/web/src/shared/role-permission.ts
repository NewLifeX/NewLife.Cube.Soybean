/**
 * 角色权限树辅助。
 *
 * 上游 `@newlifex/cube` 目前只提供权限串解析（`parsePermissionString`），
 * 角色权限弹窗需要的树扁平化、列汇总与勾选状态计算先保留在本仓库；
 * 上游提供后可删除本文件并改回共享包。
 */
import { getFieldValue } from './field-lookup';

/** 菜单上可授予的操作权限位（Role/PermissionTree 返回的 flags 项） */
export interface MenuPermissionFlag {
  /** 权限位值，如 1=查看、2=添加、4=修改、8=删除 */
  value: number;
  /** 权限位显示名 */
  name: string;
}

/** 角色权限树节点（Admin/Role/PermissionTree 返回） */
export interface RolePermissionNode {
  /** 菜单编号 */
  id: number;
  /** 菜单名（控制器名） */
  name?: string;
  /** 菜单显示名 */
  displayName?: string;
  /** 该菜单可授予的权限位 */
  flags?: MenuPermissionFlag[];
  /** 当前角色已授权的位集合 */
  granted?: number;
  /** 子菜单 */
  children?: RolePermissionNode[];
}

/** 扁平化后的权限行 */
export interface RolePermissionRow {
  /** 菜单编号 */
  id: number;
  /** 菜单名 */
  name: string;
  /** 显示名，缺省回退菜单名 */
  displayName: string;
  /** 树形层级，用于缩进 */
  depth: number;
  /** 该菜单可授予的权限位 */
  flags: MenuPermissionFlag[];
}

/** 菜单授权勾选状态 */
export type PermissionCheckState = 'none' | 'some' | 'all';

/** “全部”权限位。后端 PermissionFlags.All 序列化为 -1，JSON 输出 4294967295 */
const ALL_PERMISSION_FLAGS = -1;
const ALL_PERMISSION_FLAGS_UINT = 4294967295;

/** 读取权限位（服务端可能调整字段大小写） */
function readFlag(raw: unknown): MenuPermissionFlag | null {
  const value = getFieldValue(raw, 'value');
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return { value, name: String(getFieldValue(raw, 'name') ?? '') };
}

/** 扁平化角色权限树 */
export function flattenRolePermissionTree(
  nodes: RolePermissionNode[] | null | undefined,
  depth = 0,
): RolePermissionRow[] {
  const rows: RolePermissionRow[] = [];
  for (const node of nodes ?? []) {
    if (!node || typeof node !== 'object') continue;
    const id = getFieldValue(node, 'id');
    if (typeof id !== 'number') continue;

    const name = String(getFieldValue(node, 'name') ?? '');
    const displayName = String(getFieldValue(node, 'displayName') ?? '') || name || String(id);
    const rawFlags = getFieldValue(node, 'flags');
    const flags = Array.isArray(rawFlags)
      ? rawFlags.map(readFlag).filter((flag): flag is MenuPermissionFlag => flag !== null)
      : [];

    rows.push({ id, name, displayName, depth, flags });

    const children = getFieldValue(node, 'children');
    rows.push(...flattenRolePermissionTree(Array.isArray(children) ? (children as RolePermissionNode[]) : null, depth + 1));
  }

  return rows;
}

/** 汇总所有菜单出现过的权限位，作为清单列头 */
export function collectRolePermissionColumns(rows: RolePermissionRow[]): MenuPermissionFlag[] {
  const byValue = new Map<number, string>();
  for (const row of rows ?? []) {
    for (const flag of row.flags ?? []) {
      if (!byValue.has(flag.value)) byValue.set(flag.value, flag.name);
    }
  }

  return [...byValue.entries()].sort(([a], [b]) => a - b).map(([value, name]) => ({ value, name }));
}

/** 是否为“全部”权限（-1 或 0xFFFFFFFF） */
export function isAllPermissionFlags(flags?: number | null): boolean {
  return flags === ALL_PERMISSION_FLAGS || flags === ALL_PERMISSION_FLAGS_UINT;
}

/** 菜单是否拥有某权限位（“全部”视为拥有任意位） */
export function isMenuFlagGranted(granted: number | null | undefined, flag: number): boolean {
  if (flag == null) return false;
  if (isAllPermissionFlags(granted)) return true;

  return ((Number(granted) || 0) & flag) === flag;
}

/** 整行授权勾选状态 */
export function getPermissionCheckState(
  granted: number | null | undefined,
  applicable: MenuPermissionFlag[],
): PermissionCheckState {
  const flags = applicable ?? [];
  if (!flags.length) return 'none';
  if (isAllPermissionFlags(granted)) return 'all';

  const bits = Number(granted) || 0;
  const checked = flags.filter(flag => (bits & flag.value) === flag.value).length;
  if (checked === 0) return 'none';

  return checked === flags.length ? 'all' : 'some';
}

/** “全部”展开为当前可授权位，便于局部取消后落回具体位 */
function expandGranted(granted: number | null | undefined, applicable: MenuPermissionFlag[]): number {
  if (isAllPermissionFlags(granted)) return (applicable ?? []).reduce((bits, flag) => bits | flag.value, 0);

  return Number(granted) || 0;
}

/** 切换单个操作权限位，返回新的权限映射 */
export function toggleMenuPermissionFlag(
  map: Map<number, number>,
  menuId: number,
  applicable: MenuPermissionFlag[],
  flag: number,
  enabled: boolean,
): Map<number, number> {
  const next = new Map(map ?? []);
  const bits = enabled
    ? expandGranted(next.get(menuId), applicable) | flag
    : expandGranted(next.get(menuId), applicable) & ~flag;
  if (bits === 0) next.delete(menuId);
  else next.set(menuId, bits);

  return next;
}

/** 整行授权/取消授权，返回新的权限映射 */
export function setMenuPermission(
  map: Map<number, number>,
  menuId: number,
  applicable: MenuPermissionFlag[],
  granted: boolean,
): Map<number, number> {
  const next = new Map(map ?? []);
  if (!granted) {
    next.delete(menuId);
    return next;
  }

  const bits = (applicable ?? []).reduce((value, flag) => value | flag.value, 0);
  if (bits === 0) next.delete(menuId);
  else next.set(menuId, bits);

  return next;
}

/** 权限映射序列化为 `menuId#flags,...` */
export function serializePermissionString(map: Map<number, number> | null | undefined): string {
  return [...(map ?? new Map<number, number>()).entries()]
    .filter(([, flags]) => Number.isInteger(flags) && flags !== 0)
    .sort(([a], [b]) => a - b)
    .map(([id, flags]) => `${id}#${flags}`)
    .join(',');
}
