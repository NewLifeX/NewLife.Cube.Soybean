/**
 * AI 助手页面上下文解析（零框架依赖，便于单元测试）。
 *
 * 把前端路由还原为全局 AI 端点 `/Ai/AiChat` 所需的请求字段：
 * 目标页面（area/controller）、页面形态（list/form/detail）、表单模式与记录编号。
 */

/** 页面形态：列表 / 表单 / 详情 */
export type AiPageKind = 'list' | 'form' | 'detail';

/** 表单模式：新增 / 编辑 / 查看；非表单页为空串 */
export type AiFormMode = 'add' | 'edit' | 'view' | '';

/** AI 对话请求的页面上下文 */
export interface AiPageContext {
  /** 页面形态 */
  page: AiPageKind;
  /** 表单模式 */
  mode: AiFormMode;
  /** 当前记录编号；无记录为 0 */
  id: number;
  /** 列表查询条件 Base64（路由 `_query`） */
  query: string;
  /** 目标区域，如 Admin；非区域页面为空串 */
  area: string;
  /** 目标控制器，如 User */
  controller: string;
  /** 目标页面标识，如 Admin/User；供调试与测试断言 */
  target: string;
}

/** 表单动作段 */
const FORM_ACTIONS = new Set(['add', 'new', 'edit', 'detail']);

/** 路由段 → PascalCase，兼容 kebab-case 与下划线命名 */
function toPascalCase(segment: string) {
  return String(segment || '')
    .split(/[-_]/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** 安全取查询值并转字符串 */
function queryText(query: Record<string, unknown> | undefined, name: string) {
  const value = query?.[name];
  if (value === null || value === undefined) return '';
  return Array.isArray(value) ? String(value[0] ?? '') : String(value);
}

/**
 * 解析当前路由的 AI 页面上下文。
 *
 * 支持的路由形态：
 * - `/Admin/User` → 列表页，area=Admin，controller=User
 * - `/Admin/User/Add|New` → 新增表单页
 * - `/Admin/User/Edit` → 编辑表单页
 * - `/Admin/User/Detail` 或 `/Admin/User/Detail/5` → 详情页
 *
 * @param pathname 路由路径（不含 base 与查询串；SPA 内可直接传 `route.path`）
 * @param query 路由查询参数（`route.query`）
 * @returns 页面上下文；根路径/单段路径的 area 为空，controller 取唯一段
 */
export function resolveAiPageContext(pathname: string, query: Record<string, unknown> = {}): AiPageContext {
  const path =
    String(pathname || '/')
      .split(/[?#]/)[0]
      .replace(/\/+$/, '') || '/';
  const segments = path.split('/').filter(Boolean);

  let page: AiPageKind = 'list';
  let mode: AiFormMode = '';
  let id = Number(queryText(query, 'id')) || 0;
  let base = segments;

  // /Admin/User/Detail/5：动作段在倒数第二段，最后一段是记录编号
  const last = (segments[segments.length - 1] || '').toLowerCase();
  const previous = (segments[segments.length - 2] || '').toLowerCase();
  if (previous === 'detail' && /^\d+$/.test(last)) {
    page = 'detail';
    mode = 'view';
    id = Number(last);
    base = segments.slice(0, -2);
  } else if (FORM_ACTIONS.has(last)) {
    // /Admin/User/Add|New|Edit|Detail（记录编号经 ?id= 传递）
    base = segments.slice(0, -1);
    if (last === 'detail') {
      page = 'detail';
      mode = 'view';
    } else {
      page = 'form';
      mode = last === 'edit' ? 'edit' : 'add';
    }
  }

  // 只取前两段：区域 + 控制器。动作段已剔除，避免把 Add/Edit 当成控制器
  const targetParts = base.slice(0, 2);
  const area = targetParts.length > 1 ? toPascalCase(targetParts[0]) : '';
  const controller = toPascalCase(targetParts[targetParts.length - 1] || '');

  return {
    page,
    mode,
    id,
    query: queryText(query, '_query'),
    area,
    controller,
    target: [area, controller].filter(Boolean).join('/')
  };
}
