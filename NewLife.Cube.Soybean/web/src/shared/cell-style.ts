/**
 * 列表单元格样式与行底色（纯函数，便于单元测试）。
 *
 * 元数据契约（`DataField.props`，核心不解释，皮肤按约定消费）：
 * - `props.color`：整列文本颜色，如 `#f5222d` / `var(--el-color-danger)` / `danger`；
 * - `props.colors`：值 → 颜色映射，如 `{ "1": "success", "0": "danger" }`；
 * - `props.booleanColor`：布尔列的 `[真, 假]` 颜色；
 * - `props.rowColor`：整行固定底色；
 * - `props.rowColorField`：按该字段值（配合 `props.colors`）计算整行底色。
 *
 * 颜色统一限制在白名单内，避免把后端任意字符串写进 style 造成样式注入。
 */
import type { DataField } from '@newlifex/cube';
import { getFieldValue } from './field-lookup';

/** 语义色 → Element Plus CSS 变量 */
const SEMANTIC_COLORS: Record<string, string> = {
  primary: 'var(--el-color-primary)',
  success: 'var(--el-color-success)',
  warning: 'var(--el-color-warning)',
  danger: 'var(--el-color-danger)',
  error: 'var(--el-color-danger)',
  info: 'var(--el-color-info)'
};

const COLOR_PATTERN =
  /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/-]+\)|var\(--[a-z0-9-]+\)|[a-z]+)$/i;

/**
 * 归一化颜色值；无法识别时返回空串
 *
 * @param value 原始颜色
 * @returns 可安全写入 style 的颜色
 */
export function normalizeColor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (!text) return '';

  const semantic = SEMANTIC_COLORS[text.toLowerCase()];
  if (semantic) return semantic;

  return COLOR_PATTERN.test(text) ? text : '';
}

/** 读取对象的颜色映射（兼容 JSON 字符串） */
function colorMapOf(raw: unknown): Record<string, string> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return colorMapOf(JSON.parse(raw));
    } catch {
      return {};
    }
  }
  if (typeof raw !== 'object') return {};
  return raw as Record<string, string>;
}

function pickColor(map: Record<string, string>, value: unknown): string {
  if (value === null || value === undefined) return '';
  const key = String(value);
  const hit = Object.keys(map).find(item => item.toLowerCase() === key.toLowerCase());
  return hit === undefined ? '' : normalizeColor(map[hit]);
}

/**
 * 计算单元格文本颜色
 *
 * @param field 字段元数据
 * @param value 单元格原始值
 * @returns 颜色（空串表示使用默认色）
 */
export function resolveCellColor(field: DataField, value: unknown): string {
  const props = field.props ?? {};

  if (props.booleanColor !== undefined) {
    const list = Array.isArray(props.booleanColor) ? props.booleanColor : String(props.booleanColor).split(',');
    return normalizeColor(list[value === true || value === 1 || value === '1' ? 0 : 1]);
  }

  const mapped = pickColor(colorMapOf(props.colors), value);
  if (mapped) return mapped;

  return normalizeColor(props.color);
}

/**
 * 计算整行底色
 *
 * @param fields 列表字段
 * @param row 行数据
 * @returns 行样式；无配置时返回空对象
 */
export function resolveRowStyle(fields: DataField[], row: Record<string, unknown>): Record<string, string> {
  for (const field of fields) {
    const props = field.props ?? {};
    const fieldName = String(props.rowColorField ?? '');
    if (fieldName) {
      const color = pickColor(colorMapOf(props.colors), getFieldValue(row, fieldName));
      if (color) return { background: color };
    }
    const fixed = normalizeColor(props.rowColor);
    if (fixed) return { background: fixed };
  }
  return {};
}

/**
 * 单元格显示值的附加 CSS 类
 *
 * @param field 字段元数据
 * @returns 类名数组
 */
export function cellClassList(field: DataField): string[] {
  return String(field.class ?? '')
    .split(/\s+/)
    .map(item => item.trim())
    .filter(Boolean);
}
