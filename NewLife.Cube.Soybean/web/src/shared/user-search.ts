/**
 * 用户模糊搜索数据归一（零框架依赖，便于单元测试）。
 *
 * 后端 `/Cube/UserSearch` 返回 `{ Id, Code, Name, DisplayName }` 列表，
 * 下拉选项显示名称与代码，提交用户编号（number）。
 */

/** 用户搜索下拉选项 */
export interface UserSearchOption {
  /** 用户编号 */
  value: number;
  /** 展示文本 */
  label: string;
}

/**
 * 单条用户 → 下拉选项
 *
 * 名称优先 DisplayName（昵称），其次 Name（用户名），最后 Code；
 * 名称与代码不同时附带代码，便于区分同名用户。
 *
 * @param row 后端用户行
 * @returns 下拉选项；编号无效时返回 null
 */
export function toUserSearchOption(row: Record<string, unknown> | null | undefined): UserSearchOption | null {
  if (!row) return null;

  const id = Number(row.id ?? row.Id ?? 0);
  if (!Number.isFinite(id) || id <= 0) return null;

  const name = String(row.displayName ?? row.DisplayName ?? row.name ?? row.Name ?? row.code ?? row.Code ?? '').trim();
  const code = String(row.code ?? row.Code ?? '').trim();
  const label = name && code && name !== code ? `${name}（${code}）` : name || code || `#${id}`;

  return { value: id, label };
}

/**
 * 批量转换为下拉选项，过滤编号无效的行
 *
 * @param rows 后端用户行列表
 * @returns 下拉选项列表
 */
export function normalizeUserSearchList(rows: unknown): UserSearchOption[] {
  if (!Array.isArray(rows)) return [];

  return rows
    .map(row => toUserSearchOption(row as Record<string, unknown>))
    .filter((item): item is UserSearchOption => item !== null && item !== undefined);
}

/**
 * 拆开 axios 响应与 `{ code, message, data }` 信封，返回下拉选项
 *
 * @param payload axios 响应或业务数据
 * @returns 下拉选项列表
 */
export function unwrapUserSearchResponse(payload: unknown): UserSearchOption[] {
  let value = payload;
  for (let i = 0; i < 3; i += 1) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) break;
    const next = (value as { data?: unknown }).data;
    if (next === undefined || next === null) break;
    value = next;
  }

  return normalizeUserSearchList(value);
}
