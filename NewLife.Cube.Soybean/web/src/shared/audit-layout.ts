/**
 * 按用途设计页面的判定辅助（对齐《皮肤功能清单》SPA-66r）。
 *
 * 面向特定数据的页面不应是千篇一律的增删改查：
 * - 审计日志（`/Admin/Log`）：结论列（成功/失败）要醒目，详细信息列要给足宽度；
 * - 数据库管理（`/Admin/Db`）：按诊断流程组织，连接串脱敏。
 *
 * 本文件只做「这是不是某种用途页面」的判定与列宽建议，纯函数便于单测。
 * 后端 `ListField.MinWidth` / `ColumnMaxWidth` 与 `GetClass`（success/danger）是主依据，
 * 这里只在前端补语义列与兜底宽度。
 */
import { getFieldValue } from './field-lookup';
import { type ColumnWidthRange, readColumnWidthRange } from './column-width';

/** 审计结论列名（后端 XLog 的 Success 列，显示名被改成 Result） */
const CONCLUSION_FIELD_NAMES = ['success', 'result', 'conclusion', 'status'];
/** 审计详细信息列名（后端 XLog 的 Remark 列） */
const DETAIL_FIELD_NAMES = ['remark', 'message', 'detail', 'content'];
/** 审计时间列名 */
const TIME_FIELD_NAMES = ['createtime', 'time', 'timestamp'];

/**
 * 是否为审计日志页面。
 *
 * @param type 实体接口前缀，如 `/Admin/Log`
 * @returns 是否审计日志
 */
export function isAuditLogPage(type: string): boolean {
  return /(^|\/)log$/i.test((type ?? '').replace(/\/+$/, ''));
}

/**
 * 列在审计页里的用途分类。
 *
 * @param name 字段名
 * @returns 结论 / 详情 / 时间 / 其它
 */
export function auditColumnRole(name: string): 'conclusion' | 'detail' | 'time' | 'other' {
  const key = (name ?? '').trim().toLowerCase();
  if (CONCLUSION_FIELD_NAMES.includes(key)) return 'conclusion';
  if (DETAIL_FIELD_NAMES.includes(key)) return 'detail';
  if (TIME_FIELD_NAMES.includes(key)) return 'time';
  return 'other';
}

/** 审计页列的兜底宽度区间：后端未声明 minWidth/columnMaxWidth 时使用 */
const AUDIT_FALLBACK_RANGE: Record<'conclusion' | 'detail', ColumnWidthRange> = {
  // 结论列只需容纳「成功 / 失败」标签，短而醒目
  conclusion: { minWidth: 90, maxWidth: 120 },
  // 详细信息是本页重心：短消息不铺满，长消息到上限后省略并可悬浮看全文
  detail: { minWidth: 320, maxWidth: 640 }
};

/**
 * 列宽区间：显式元数据优先，审计页的结论/详情列在缺省时补兜底区间。
 *
 * @param field 字段元数据
 * @param auditPage 是否审计日志页面
 * @returns 列宽区间；非区间列返回 undefined
 */
export function resolvePurposeColumnRange(
  field: Record<string, unknown>,
  auditPage: boolean
): ColumnWidthRange | undefined {
  const declared = readColumnWidthRange(field);
  if (declared) return declared;
  if (!auditPage) return undefined;

  const name = String(getFieldValue(field, 'name') ?? '');
  const role = auditColumnRole(name);
  return role === 'conclusion' || role === 'detail' ? AUDIT_FALLBACK_RANGE[role] : undefined;
}

/**
 * 列在审计页的附加样式类。
 *
 * 结论列加 `entity-list__col-conclusion`：文字加粗并沿用后端 `GetClass`
 * 下发的 success/danger 单元格颜色，让成功/失败一眼可辨。
 *
 * @param fieldName 字段名
 * @param auditPage 是否审计日志页面
 * @returns 类名数组
 */
export function auditColumnClasses(fieldName: string, auditPage: boolean): string[] {
  if (!auditPage) return [];
  const role = auditColumnRole(fieldName);
  if (role === 'conclusion') return ['entity-list__col-conclusion'];
  if (role === 'detail') return ['entity-list__col-detail'];
  return [];
}
