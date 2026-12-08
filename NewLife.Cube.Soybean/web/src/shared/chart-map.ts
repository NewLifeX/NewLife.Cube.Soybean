/**
 * 离线中国地图与省级名称归一（对齐《皮肤功能清单》SPA-30r）。
 *
 * 后端 `/charts` 含 `series.type=map` 时，前端用随包发布的 GeoJSON 渲染离线中国地图，
 * 不引用任何在线地图服务。地区库给的是「北京市」「内蒙古自治区」全称，
 * GeoJSON 用「北京」「内蒙古」简称，这里负责两者归一。
 *
 * 纯函数（除 GeoJSON 懒加载）便于单元测试。
 */

/** 地图注册名。与 ECharts map 类型、散点 coordinateSystem 共用 */
export const CHINA_MAP_NAME = 'china';

/** 简称 → 全称。地区库与 GeoJSON 各用一套写法，按图查两遍 */
const PROVINCE_ALIAS: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区'
};

/** 省名后缀：由长到短，避免「广西壮族自治区」被截成「广西壮族」 */
const PROVINCE_SUFFIX = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/u;

/**
 * 把地区名称统一成简称。
 *
 * @param name 地区名（全称、简称均可）
 * @returns 简称；无法识别时原样返回
 */
export function toProvinceShortName(name: string): string {
  const text = (name ?? '').trim();
  if (!text) return text;

  if (PROVINCE_ALIAS[text]) return text;
  const short = text.replace(PROVINCE_SUFFIX, '');
  return PROVINCE_ALIAS[short] ? short : short || text;
}

/**
 * 把地区名称归一成 GeoJSON 能识别的省名（简称）。
 *
 * @param name 地区名（可能带「省」「市」「自治区」等后缀，也可能是简称）
 * @returns GeoJSON 省名；无法识别时原样返回
 */
export function normalizeProvinceName(name: string): string {
  const text = (name ?? '').trim();
  if (!text) return text;

  const short = toProvinceShortName(text);
  if (PROVINCE_ALIAS[short]) return short;
  // 兜底：按全称反查简称（如个别来源直接给「内蒙古自治区」以外的写法）
  const matched = Object.entries(PROVINCE_ALIAS).find(([, full]) => full === text);
  return matched ? matched[0] : short;
}

/**
 * 图表配置是否含地图系列。
 *
 * @param charts 后端 `charts` 返回的 ECharts 配置数组
 * @returns 是否含 `series.type=map`
 */
export function hasMapSeries(charts: unknown[] | null | undefined): boolean {
  if (!Array.isArray(charts)) return false;
  return charts.some(item => {
    if (!item || typeof item !== 'object') return false;
    const series = (item as Record<string, unknown>).series;
    if (!Array.isArray(series)) return false;
    return series.some(one => Boolean(one) && (one as Record<string, unknown>).type === 'map');
  });
}

/**
 * 图表是否有任何有效内容（空数组、空对象、全空图表都视为无数据）。
 *
 * 列表页挂载时用 `{prefix}/charts` 的探测结果决定是否显示图表入口（SPA-30r）。
 *
 * @param charts `/charts` 返回数据
 * @returns 是否有可渲染图表
 */
export function hasChartData(charts: unknown): boolean {
  if (!Array.isArray(charts) || charts.length === 0) return false;
  return charts.some(item => Boolean(item) && typeof item === 'object' && Object.keys(item as object).length > 0);
}

/**
 * 地图数据对齐 GeoJSON 简称。
 *
 * 地区库给的是「北京市」「内蒙古自治区」，GeoJSON 用「北京」「内蒙古」，
 * 不改名的话地图上不会有任何区域被着色。
 *
 * @param item 原始 ECharts 配置
 * @returns 地图系列已完成简称归一的配置；非地图图表原样返回
 */
export function normalizeMapOption<T>(item: T): T {
  if (!item || typeof item !== 'object') return item;
  const chart = item as Record<string, unknown>;
  const series = chart.series;
  if (!Array.isArray(series)) return item;

  const next = series.map(one => {
    const value = one as Record<string, unknown> | null;
    if (!value || value.type !== 'map' || !Array.isArray(value.data)) return one;
    return {
      ...value,
      data: (value.data as unknown[]).map(entry => {
        if (!entry || typeof entry !== 'object') return entry;
        const row = entry as Record<string, unknown>;
        const rawName = row.name ?? row.Name;
        if (rawName === undefined || rawName === null) return entry;
        return { ...row, name: normalizeProvinceName(String(rawName)) };
      })
    };
  });

  return { ...chart, series: next } as T;
}

/**
 * 生成 ECharts 地图散点系列使用的 geo 组件名。
 *
 * 地图系列的 `map` 字段未声明时补上 `china`，避免后端只给 `type=map` 时渲染空白。
 *
 * @param item 原始 ECharts 配置
 * @returns 补齐 `map` 名的配置
 */
export function ensureChinaMapName<T>(item: T): T {
  if (!item || typeof item !== 'object') return item;
  const chart = item as Record<string, unknown>;
  const series = chart.series;
  if (!Array.isArray(series)) return item;

  let changed = false;
  const next = series.map(one => {
    const value = one as Record<string, unknown> | null;
    if (!value || value.type !== 'map') return one;
    if (value.map) return one;
    changed = true;
    return { ...value, map: CHINA_MAP_NAME };
  });

  return changed ? ({ ...chart, series: next } as T) : item;
}

/** GeoJSON 已加载标记，同一会话只注册一次 */
let chinaRegistered = false;

/**
 * 懒加载并注册离线中国地图。
 *
 * GeoJSON 随前端包发布（`src/assets/geo/china.json`），运行期不打网络。
 *
 * @param register 注册函数（ECharts 的 registerMap）
 * @returns 注册成功返回 true
 */
export async function ensureChinaMap(register: (name: string, geoJson: unknown) => void): Promise<boolean> {
  if (chinaRegistered) return true;
  try {
    const mod = (await import('@/assets/geo/china.json')) as unknown;
    const data =
      mod && typeof mod === 'object' && 'default' in (mod as Record<string, unknown>)
        ? (mod as Record<string, unknown>).default
        : mod;
    register(CHINA_MAP_NAME, data);
    chinaRegistered = true;
    return true;
  } catch {
    return false;
  }
}

/** 仅供测试重置注册标记 */
export function resetChinaMapRegistered() {
  chinaRegistered = false;
}
