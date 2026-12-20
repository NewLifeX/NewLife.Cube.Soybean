/**
 * 六套策展主题气质（参考最新 Vue 皮肤设计稿）。
 *
 * 每套气质是一组主色/语义色与浅深表面令牌，不改变布局与组件位置；
 * 主题族、明暗与密度互相独立，用户可在本地切换并持久化。
 */

/** 主题族标识 */
export type CubeThemeFamily = 'qinglan' | 'qingchuan' | 'songmo' | 'mushan' | 'xuansu' | 'chapo';

/** 主题族或用户自定义颜色 */
export type CubeThemeSelection = CubeThemeFamily | 'custom';

/** 一套主题的调色板（与 Element Plus / Soybean 主题颜色键一致） */
export interface CubeThemePalette {
  primary: string;
  info: string;
  success: string;
  warning: string;
  error: string;
}

/** 浅/深模式下的表面与正文颜色（rgb 三元组，供 CSS 变量使用） */
export interface CubeThemeSurface {
  layout: string;
  container: string;
  baseText: string;
}

/** 主题气质定义 */
export interface CubeThemePreset {
  id: CubeThemeFamily;
  /** i18n 文案键 */
  nameKey: string;
  /** 主色与语义色 */
  palette: CubeThemePalette;
  /** 浅色表面 */
  light: CubeThemeSurface;
  /** 深色表面 */
  dark: CubeThemeSurface;
}

export const CUBE_THEME_FAMILY_KEY = 'cubeThemeFamily';
export const DEFAULT_CUBE_THEME_FAMILY: CubeThemeFamily = 'qinglan';

/** 六套主题气质定义（色值取自最新 Vue 皮肤令牌） */
export const CUBE_THEME_PRESETS: readonly CubeThemePreset[] = [
  {
    id: 'qinglan',
    nameKey: 'theme.family.qinglan',
    palette: { primary: '#2C5FA8', info: '#266C82', success: '#1F7353', warning: '#8B5B12', error: '#B43C3B' },
    light: { layout: '243 246 245', container: '255 255 255', baseText: '23 41 44' },
    dark: { layout: '14 22 26', container: '20 31 36', baseText: '233 241 240' }
  },
  {
    id: 'qingchuan',
    nameKey: 'theme.family.qingchuan',
    palette: { primary: '#2563EB', info: '#246E93', success: '#1D7653', warning: '#8B5B12', error: '#B83D40' },
    light: { layout: '244 247 252', container: '255 255 255', baseText: '24 36 59' },
    dark: { layout: '13 21 34', container: '22 34 51', baseText: '235 242 252' }
  },
  {
    id: 'songmo',
    nameKey: 'theme.family.songmo',
    palette: { primary: '#2D6354', info: '#2E6372', success: '#3D773B', warning: '#845A18', error: '#A63D33' },
    light: { layout: '243 240 232', container: '255 253 248', baseText: '41 42 36' },
    dark: { layout: '20 21 16', container: '27 28 23', baseText: '240 234 220' }
  },
  {
    id: 'mushan',
    nameKey: 'theme.family.mushan',
    palette: { primary: '#5B4BB5', info: '#2D6C9A', success: '#227555', warning: '#895B14', error: '#B23C51' },
    light: { layout: '244 241 249', container: '255 255 255', baseText: '36 31 53' },
    dark: { layout: '18 15 27', container: '26 22 39', baseText: '240 236 249' }
  },
  {
    id: 'xuansu',
    nameKey: 'theme.family.xuansu',
    palette: { primary: '#1F1F1D', info: '#376A7D', success: '#1E7353', warning: '#865C15', error: '#B23831' },
    light: { layout: '244 244 242', container: '255 255 255', baseText: '24 24 22' },
    dark: { layout: '14 14 14', container: '24 24 23', baseText: '239 239 234' }
  },
  {
    id: 'chapo',
    nameKey: 'theme.family.chapo',
    palette: { primary: '#7F532F', info: '#2F6E7A', success: '#397142', warning: '#7D6500', error: '#B24235' },
    light: { layout: '245 240 231', container: '255 253 248', baseText: '43 33 22' },
    dark: { layout: '20 16 10', container: '28 23 16', baseText: '244 235 221' }
  }
];

/** 六套主题编号（用于主题抽屉遍历） */
export const CUBE_THEME_FAMILIES: readonly CubeThemeFamily[] = CUBE_THEME_PRESETS.map(item => item.id);

/** 判断是否为内置主题族 */
export function isCubeThemeFamily(value: unknown): value is CubeThemeFamily {
  return CUBE_THEME_PRESETS.some(item => item.id === value);
}

/** 按编号获取主题气质，未知值回退默认清岚 */
export function getCubeThemePreset(id: string | null | undefined): CubeThemePreset {
  return CUBE_THEME_PRESETS.find(item => item.id === id) ?? CUBE_THEME_PRESETS[0];
}
