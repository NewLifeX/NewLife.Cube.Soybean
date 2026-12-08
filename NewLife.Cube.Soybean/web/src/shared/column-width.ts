/**
 * 列表列宽区间自适应（对齐《皮肤功能清单》SPA-21s）。
 *
 * 后端 `ListField.MinWidth` / `ColumnMaxWidth` 下发为 `minWidth` / `columnMaxWidth`：
 * 声明区间的列按内容在最小与最大之间撑开，超出上限后省略并可悬浮查看全文；
 * 未声明的列保持原宽度，不做整表 auto（Element Plus 整表 auto 会把表头塞进
 * `el-table__body tr`，所有「点第一行」的交互都会失效）。
 *
 * 纯函数，便于单元测试；列宽最终通过 CSS 变量的行内样式落到单元格。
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

/**
 * 区间列的行内样式：用 CSS 变量承载上下限。
 *
 * 表头与单元格分别读取 `--col-min` / `--col-max` 约束自身宽度，
 * 不改变整表 `table-layout`，因此不影响 Element Plus 的固定表头结构。
 *
 * @param range 列宽区间
 * @returns 可绑定到 `:style` 的对象
 */
export function columnWidthStyle(range: ColumnWidthRange | undefined): Record<string, string> {
  if (!range) return {};
  return {
    '--col-min': `${range.minWidth}px`,
    '--col-max': `${range.maxWidth}px`
  };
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
 * 区间列的单元格类名。
 *
 * 有区间即加 `entity-list__col-range`，再由 `--col-min/--col-max` 分别决定
 * 下限与上限；与字段自带的样式类合并，保持原有着色等效果。
 *
 * @param field 字段元数据
 * @param extraClasses 字段自带类名（`field.class` 拆分结果）
 * @returns 类名数组
 */
export function rangeColumnClasses(range: ColumnWidthRange | undefined, extraClasses: string[] = []): string[] {
  const classes = extraClasses.filter(Boolean);
  if (range) classes.push('entity-list__col-range');
  return classes;
}
