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
  /** 受限（租户管理员）时只能改动的权限位；缺省表示可改全部 */
  ownedFlags?: number[];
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
  depth = 0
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
    rows.push(
      ...flattenRolePermissionTree(Array.isArray(children) ? (children as RolePermissionNode[]) : null, depth + 1)
    );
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
  applicable: MenuPermissionFlag[]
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
  enabled: boolean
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
  granted: boolean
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

/* ---------------- 整菜单批量操作（SPA-49r） ---------------- */

/**
 * 核对权限树响应里的受限标记（租户管理员）。
 *
 * 兼容 `{ restricted: true }` 与 `{ data: { restricted: true } }` 两种包装。
 *
 * @param payload PermissionTree 响应
 * @returns 是否受限
 */
export function readRestricted(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const direct = getFieldValue(payload, 'restricted');
  if (direct !== undefined) return direct === true;

  return getFieldValue(getFieldValue(payload, 'data'), 'restricted') === true;
}

/**
 * 受限模式下由当前值推算「自己拥有的权限位」。
 *
 * 没有独立的下发字段时，只能改自己已有的位——即当前值里已勾选的位。
 * 菜单未授权时没有任何可操作的位，因此返回空集合。
 *
 * @param granted 当前权限位（可为“全部”）
 * @param applicable 该菜单可授权位
 * @returns 自己拥有的位值集合
 */
export function resolveOwnedFlags(granted: number | null | undefined, applicable: MenuPermissionFlag[]): number[] {
  const flags = applicable ?? [];
  if (!flags.length) return [];
  const bits = expandGranted(granted, flags);
  return flags.filter(flag => (bits & flag.value) === flag.value).map(flag => flag.value);
}

/**
 * 整菜单批量操作类型。
 *
 * - `all`：全部权限（受限时只补自己拥有的位）
 * - `read`：只读权限（只保留查看位）
 * - `none`：清空权限（受限时保留自己拥有的位）
 */
export type PermissionBatchKind = 'all' | 'read' | 'none';

/** 只读（查看）位值 */
export const PERMISSION_READ_FLAGS: readonly number[] = [0x01];

/**
 * 判断某菜单的某权限位在受限模式下能否改动。
 *
 * @param flag 权限位
 * @param ownedFlags 自己拥有的位；undefined 表示不受限
 * @returns 是否可改
 */
export function canChangeMenuFlag(flag: number, ownedFlags?: number[]): boolean {
  if (ownedFlags === undefined) return true;
  return ownedFlags.includes(flag);
}

/**
 * 对单个菜单求批量操作后的权限位。
 *
 * @param granted 当前权限位
 * @param applicable 该菜单可授权位
 * @param kind 批量操作类型
 * @param ownedFlags 受限时自己拥有的位；undefined 表示不受限
 * @returns 新的权限位；0 表示取消授权
 */
export function applyPermissionBatch(
  granted: number | null | undefined,
  applicable: MenuPermissionFlag[],
  kind: PermissionBatchKind,
  ownedFlags?: number[]
): number {
  const flags = Array.isArray(applicable) ? applicable : [];
  if (!flags.length) return 0;
  const current = expandGranted(granted, flags);

  // 每个可授权位分别判断：受限时无权改动的位保持原值（既不能加也不能删）
  const changed: number[] = [];
  for (let index = 0; index < flags.length; index += 1) {
    const flag = flags[index];
    const value = flag ? Number(flag.value) : 0;
    if (value) {
      const isOwned = ownedFlags === undefined || ownedFlags.includes(value);
      const isWanted = kind === 'all' || (kind === 'read' && PERMISSION_READ_FLAGS.includes(value));
      // 自己拥有的位按批量意图改写：全部=给、只读=仅查看、清空=不给；
      // 无权改动的位保持原值（按位与判断是否已授权）
      const isSet = (current & value) === value;
      if (isOwned ? isWanted : isSet) changed.push(value);
    }
  }

  // 位值互不重叠，累加即合并
  let bits = 0;
  for (let index = 0; index < changed.length; index += 1) bits += changed[index];
  return bits;
}

/**
 * 对整棵树应用批量操作。
 *
 * @param map 当前权限映射
 * @param rows 扁平化后的权限行
 * @param kind 批量操作类型
 * @param ownedFlagsByMenu 受限时每菜单自己拥有的位；undefined 表示不受限
 * @returns 新的权限映射
 */
export function applyPermissionBatchToMap(
  map: Map<number, number> | null | undefined,
  rows: RolePermissionRow[],
  kind: PermissionBatchKind,
  ownedFlagsByMenu?: Map<number, number[]> | null
): Map<number, number> {
  const next = new Map<number, number>();
  for (const row of rows ?? []) {
    const owned = ownedFlagsByMenu ? (ownedFlagsByMenu.get(row.id) ?? []) : undefined;
    const bits = applyPermissionBatch(map?.get(row.id), row.flags, kind, owned);
    if (bits !== 0) next.set(row.id, bits);
  }

  return next;
}

/**
 * 受限模式下每菜单「自己拥有的位」。
 *
 * @param map 当前权限映射
 * @param rows 扁平化后的权限行
 * @returns 菜单编号 → 拥有位
 */
export function collectOwnedFlags(
  map: Map<number, number> | null | undefined,
  rows: RolePermissionRow[]
): Map<number, number[]> {
  const result = new Map<number, number[]>();
  for (const row of rows ?? []) {
    result.set(row.id, resolveOwnedFlags(map?.get(row.id), row.flags));
  }
  return result;
}
