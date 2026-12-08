/**
 * 列表列宽区间自适应（对齐《皮肤功能清单》SPA-21s）。
 *
 * 后端 `ListField.MinWidth` / `ColumnMaxWidth` 下发为 `minWidth` / `columnMaxWidth`：
 * 声明区间的列按内容在最小与最大之间撑开，超出上限后省略并可悬浮查看全文；
 * 未声明的列保持原宽度，不做整表 auto/`table-layout: auto`（Element Plus 整表 auto 会把
 * 表头塞进 `el-table__body tr`，所有「点第一行」的交互都会失效）。
 *
 * ⚠️ 不能指望 `el-table-column` 上的 `:style` 落到 `th/td`：`ElTableColumn` 没有 `style` prop，
 * 透传的样式只挂在它渲染的隐藏占位元素上。也不能只给 `min-width` 再用 CSS `max-width` 兜上限，
 * 因为固定布局会把列宽钉在 `realWidth`（= `width ?? minWidth`），且开了 `show-overflow-tooltip`
 * 时 `.cell` 宽度被写死为 `realWidth - 1`，区间列永远停在最小值。
 *
 * 因此这里按「表头 + 当前页内容」估算一个落在区间内的具体列宽（`estimateColumnWidth`），
 * 作为 `width` 交给 Element Plus 的画布计算；内容变化（翻页/筛选）后由列表页重新估算。
 *
 * 全部为纯函数，便于单元测试。
 */
import { getFieldValue } from './field-lookup';

/** 列宽区间 */
export interface ColumnWidthRange {
  /** 最小宽度（像素） */
  minWidth: number;
  /** 最大宽度（像素）；与 minWidth 相等即等价固定宽度 */
  maxWidth: number;
}

/** 声明的最小宽度保护下限：低于该值时表头与短值会被挤压 */
const MIN_FLOOR = 60;
/** 声明的最大宽度保护上限：超过该值时内容行会被撑得过长 */
const MAX_CEIL = 1200;
/** 默认最大宽度：只声明最小值时使用的上限 */
const DEFAULT_MAX_WIDTH = 420;

/** 文本测量常量：单元格左右内边距合计（Element Plus `.cell` padding 12px × 2） */
export const CELL_PADDING = 24;
/** 排序箭头占位 */
export const SORT_ICON_WIDTH = 18;
/** 每个半角字符的平均像素 */
const CHAR_PX = 7.5;

/** 读取正整数；非数字或非正值返回 undefined */
function positiveInt(value: unknown): number | undefined {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num);
}

/**
 * 解析字段声明的列宽区间。
 *
 * - 两者都声明：取 [min, max]，并保证 min ≤ max；
 * - 只声明 min：上限取 `max(min, 420)`；
 * - 只声明 max：下限取 `min(max, 120)`；
 * - 都未声明：返回 undefined（该列保持原宽度）。
 *
 * @param field 字段元数据（大小写容错）
 * @returns 归一后的区间
 */
export function readColumnWidthRange(field: Record<string, unknown> | null | undefined): ColumnWidthRange | undefined {
  if (!field) return undefined;

  const rawMin = positiveInt(getFieldValue(field, 'minWidth'));
  const rawMax = positiveInt(getFieldValue(field, 'columnMaxWidth'));
  if (rawMin === undefined && rawMax === undefined) return undefined;

  let minWidth = rawMin ?? Math.min(rawMax as number, 120);
  let maxWidth = rawMax ?? Math.max(rawMin as number, DEFAULT_MAX_WIDTH);

  minWidth = Math.max(MIN_FLOOR, Math.min(minWidth, MAX_CEIL));
  maxWidth = Math.max(MIN_FLOOR, Math.min(maxWidth, MAX_CEIL));
  if (maxWidth < minWidth) maxWidth = minWidth;

  return { minWidth, maxWidth };
}

/** 单个字符的显示宽度：CJK/全角记 2，其它记 1 */
function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  const wide =
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6);
  return wide ? 2 : 1;
}

/**
 * 文本的显示宽度（单位：半角字符）。
 *
 * @param text 文本
 * @returns 半角字符宽度合计
 */
export function textDisplayWidth(text: unknown): number {
  const value = String(text ?? '');
  let total = 0;
  // 按码点遍历，避免代理对被拆成两个字符
  for (const char of value) total += charWidth(char);
  return total;
}

/** 文本 + 内边距对应的像素宽度 */
function pixelsOf(text: unknown): number {
  return Math.ceil(textDisplayWidth(text) * CHAR_PX) + CELL_PADDING;
}

/** 把宽度收敛到区间内 */
function clamp(value: number, range: ColumnWidthRange): number {
  return Math.max(range.minWidth, Math.min(range.maxWidth, Math.round(value)));
}

/**
 * 区间列是否等价固定宽度（min 与 max 相等）。
 *
 * @param range 列宽区间
 * @returns 是否固定
 */
export function isFixedWidthRange(range: ColumnWidthRange | undefined): boolean {
  return Boolean(range) && range?.minWidth === range?.maxWidth;
}

/**
 * 估算区间列的列宽。
 *
 * 取「表头宽度」与「当前页内容最长值」的较大者，再收敛到 [minWidth, maxWidth]：
 * - 内容短时落在最小值；
 * - 内容长时撑开到上限，超过上限的文本由 `show-overflow-tooltip` 省略并可悬浮看全文；
 * - `minWidth === maxWidth` 时等价固定宽度。
 *
 * 中文/全角字符按 2 个半角宽度计，避免中文列被明显估窄。
 *
 * @param range 列宽区间（未声明的列不需要估算）
 * @param header 表头文字
 * @param cellTexts 当前页该列的单元格文本
 * @param sortable 是否可排序（占用排序箭头宽度）
 * @returns 具体列宽（像素）
 */
export function estimateColumnWidth(
  range: ColumnWidthRange,
  header: unknown,
  cellTexts: readonly unknown[] = [],
  sortable = false
): number {
  const icon = sortable ? SORT_ICON_WIDTH : 0;
  let widest = pixelsOf(header) + icon;

  for (const text of cellTexts) {
    if (text === undefined || text === null || text === '') continue;
    const width = pixelsOf(text);
    // 已超过上限就不必继续测量：长文本一律截断
    if (width >= range.maxWidth) return range.maxWidth;
    if (width > widest) widest = width;
  }

  return clamp(widest, range);
}

/**
 * 解析列的最终宽度。
 *
 * 后端显式声明了数字 `width` 时以它为准；声明了 `'auto'` 或只声明了区间时使用估算宽度；
 * 两者都没有返回 undefined（交给 Element Plus 默认布局）。
 *
 * @param range 列宽区间
 * @param declaredWidth 字段声明的宽度（数值或 'auto'）
 * @param estimate 估算宽度（仅区间列使用）
 * @returns 列宽像素；undefined 表示不做声明
 */
export function resolveDeclaredColumnWidth(
  range: ColumnWidthRange | undefined,
  declaredWidth: number | 'auto' | undefined,
  estimate?: number
): number | undefined {
  if (typeof declaredWidth === 'number' && declaredWidth > 0) return Math.round(declaredWidth);
  if (!range) return undefined;
  if (estimate !== undefined && Number.isFinite(estimate)) return clamp(estimate, range);
  return range.minWidth;
}

/**
 * 区间列的类名：与字段自带样式类合并，保持原有着色等效果。
 *
 * 区间列额外带 `entity-list__col-range`，用于给单元格加省略样式。
 *
 * @param range 列宽区间
 * @param extraClasses 字段自带类名（`field.class` 拆分结果）
 * @returns 类名数组
 */
export function rangeColumnClasses(range: ColumnWidthRange | undefined, extraClasses: string[] = []): string[] {
  const classes = extraClasses.filter(Boolean);
  if (range) classes.push('entity-list__col-range');
  return classes;
}
