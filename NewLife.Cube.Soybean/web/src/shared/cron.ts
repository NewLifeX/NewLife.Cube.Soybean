/**
 * Cron 表达式纯逻辑（对齐《皮肤功能清单》SPA-34r）。
 *
 * 后端把 Cron 字段标记为 `itemType=cron`。前端需要：
 * - 六段（秒 分 时 日 月 周）拆分与合并，段数不足时给出提示；
 * - 星期英文缩写（MON 等）在提交前归一为数字；
 * - 常用模板与当前表达式的「人话」预览。
 *
 * 本文件只做字符串处理，不依赖 Vue / i18n，便于单元测试；
 * 人话预览需要文案，故以「片段」形式返回，由组件翻译。
 */

/** 六段名称，顺序与表达式一致 */
export const CRON_SEGMENTS = ['second', 'minute', 'hour', 'day', 'month', 'week'] as const;

/** 段名 */
export type CronSegment = (typeof CRON_SEGMENTS)[number];

/** 每段的取值范围提示 */
export const CRON_SEGMENT_RANGES: Record<CronSegment, string> = {
  second: '0-59',
  minute: '0-59',
  hour: '0-23',
  day: '1-31',
  month: '1-12',
  week: '0-6'
};

/** 星期英文缩写 → 数字（0=周日，1=周一 … 6=周六，与 Quartz/Cron 取值一致） */
export const CRON_WEEK_MAP: Record<string, string> = {
  SUN: '0',
  MON: '1',
  TUE: '2',
  WED: '3',
  THU: '4',
  FRI: '5',
  SAT: '6'
};

/** 模板定义：id 对应 i18n 词条 `cron.preset.*` */
export interface CronPreset {
  /** 词条名 */
  key: string;
  /** 六段表达式 */
  value: string;
}

/** 常用模板 */
export const CRON_PRESETS: CronPreset[] = [
  { key: 'cron.presetEveryMinute', value: '* * * * * *' },
  { key: 'cron.presetEvery5Minutes', value: '0 */5 * * * *' },
  { key: 'cron.presetEveryHour', value: '0 0 * * * *' },
  { key: 'cron.presetEveryDay9', value: '0 0 9 * * *' },
  { key: 'cron.presetWorkday9', value: '0 0 9 ? * 1-5' },
  { key: 'cron.presetMonday9', value: '0 0 9 ? * 1' },
  { key: 'cron.presetMonthly1', value: '0 0 0 1 * *' }
];

/**
 * 把星期英文缩写替换成数字，其它 token 原样保留。
 *
 * 只处理第六段（周）；`1-5`、`MON-FRI`、`MON,WED` 等写法都按 token 逐词替换。
 *
 * @param input 原始表达式
 * @returns 归一后的表达式；段数不变
 */
export function normalizeCronWeek(input: string): string {
  const parts = (input ?? '').trim().split(/\s+/).filter(Boolean);
  return parts
    .map((part, index) => {
      if (index !== 5) return part;
      // 整段也可能是 `MON-FRI/2` 这类组合，按单词边界替换即可
      return part.replace(/[A-Za-z]+/g, word => CRON_WEEK_MAP[word.toUpperCase()] ?? word);
    })
    .join(' ');
}

/**
 * 拆分表达式为六段；缺失的段补 `*`。
 *
 * @param expression 表达式
 * @returns 六段值
 */
export function splitCron(expression: string): string[] {
  const parts = (expression ?? '').trim().split(/\s+/).filter(Boolean);
  return CRON_SEGMENTS.map((_, index) => parts[index] ?? '*');
}

/**
 * 表达式段数（去重空段后）。
 *
 * @param expression 表达式
 * @returns 段数
 */
export function cronSegmentCount(expression: string): number {
  return (expression ?? '').trim().split(/\s+/).filter(Boolean).length;
}

/**
 * 是否六段完整表达式。
 *
 * @param expression 表达式
 * @returns true 表示段数足够
 */
export function isCompleteCron(expression: string): boolean {
  return cronSegmentCount(expression) === 6;
}

/**
 * 由六段拼回表达式（去空、补 `*`、星期归一）。
 *
 * @param segments 六段值
 * @returns 表达式
 */
export function joinCron(segments: string[]): string {
  const parts = CRON_SEGMENTS.map((_, index) => (segments[index] ?? '').trim() || '*');
  return normalizeCronWeek(parts.join(' '));
}

/** 人话预览片段：静态词条或带参数的词条 */
export interface CronSummaryPart {
  /** i18n 词条名 */
  key: string;
  /** 插值参数 */
  params?: Record<string, string>;
}

/** 星期数字 → i18n 词条 */
const WEEK_LABELS: Record<string, string> = {
  '0': 'cron.weekSun',
  '1': 'cron.weekMon',
  '2': 'cron.weekTue',
  '3': 'cron.weekWed',
  '4': 'cron.weekThu',
  '5': 'cron.weekFri',
  '6': 'cron.weekSat',
  '7': 'cron.weekSun'
};

/** 周名词：数字或英文缩写都转成词条名 */
function weekLabel(value: string): string {
  const text = value.trim().toUpperCase();
  if (WEEK_LABELS[text]) return WEEK_LABELS[text];
  const mapped = CRON_WEEK_MAP[text];
  if (mapped && WEEK_LABELS[mapped]) return WEEK_LABELS[mapped];
  return text;
}

/**
 * 单段的人话片段。
 *
 * 覆盖通配（* / ?）、步进（*\/n）、区间、枚举、单值五类写法；
 * 星期标签用整词（周一），不再套「第 … 星期」。
 *
 * @param segment 段名
 * @param value 段值
 * @returns 预览片段
 */
export function describeCronSegment(segment: CronSegment, value: string): CronSummaryPart {
  const text = (value ?? '').trim() || '*';
  const unitKey = `cron.unit.${segment}`;

  if (segment === 'week' && text === '?') return { key: 'cron.anyWeek' };
  if (text === '*') return { key: 'cron.everyUnit', params: { unit: unitKey } };
  if (text === '?') return { key: 'cron.anyUnit', params: { unit: unitKey } };

  const step = /^\*\/(\d+)$/.exec(text);
  if (step) return { key: 'cron.everyStep', params: { step: step[1], unit: unitKey } };

  const range = /^([^-/]+)-([^-/]+)(\/\d+)?$/.exec(text);
  if (range) {
    const from = segment === 'week' ? weekLabel(range[1]) : range[1];
    const to = segment === 'week' ? weekLabel(range[2]) : range[2];
    return { key: 'cron.rangeUnit', params: { from, to, unit: unitKey } };
  }

  const list = text.split(',');
  if (list.length > 1) {
    const names = list.map(item => (segment === 'week' ? weekLabel(item) : item));
    return { key: 'cron.listUnit', params: { list: names.join(' / '), unit: unitKey } };
  }

  if (segment === 'week') return { key: weekLabel(text) };

  return { key: 'cron.atUnit', params: { value: text, unit: unitKey } };
}

/**
 * 六段表达式的完整人话预览片段。
 *
 * @param expression 表达式
 * @returns 预览片段；段数不足时返回空数组（由组件提示不完整）
 */
export function describeCron(expression: string): CronSummaryPart[] {
  if (!isCompleteCron(expression)) return [];
  const segments = splitCron(expression);
  return CRON_SEGMENTS.map((segment, index) => describeCronSegment(segment, segments[index]));
}
