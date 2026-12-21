/**
 * Soybean 皮肤专属设置（/Admin/Soybean）的读取与明暗主题规则。
 *
 * 站点默认主题只在内存中覆盖当前主题模式：用户没有主动保存过主题偏好时生效，
 * 不写入 localStorage；用户手动选择后仍按原逻辑持久化并优先于站点默认值。
 */
import { getFieldValue } from './field-lookup';

/** 皮肤设置接口路径（相对 /api 前缀） */
export const SKIN_SETTING_PATH = '/Admin/Soybean';

/**
 * 归一化后端 DefaultTheme：system 映射为 Soybean 的 auto，非法值返回 null。
 *
 * @param value 后端返回的 defaultTheme
 * @returns Soybean 主题模式；无法识别时返回 null
 */
export function normalizeDefaultTheme(value: unknown): UnionKey.ThemeScheme | null {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (text === 'auto' || text === 'system') return 'auto';
  if (text === 'light' || text === 'dark') return text;
  return null;
}

/**
 * 从皮肤设置响应中解析默认明暗主题。
 * 兼容 Axios 响应包装、后端 data 包装、直接返回配置对象及 PascalCase 字段。
 *
 * @param response /Admin/Soybean 响应
 * @returns Soybean 主题模式；缺失或非法时返回 null
 */
export function resolveDefaultTheme(response: unknown): UnionKey.ThemeScheme | null {
  const outer = getFieldValue(response, 'data') ?? response;
  const inner = getFieldValue(outer, 'data') ?? outer;
  return normalizeDefaultTheme(getFieldValue(inner, 'defaultTheme'));
}

/**
 * 判断用户是否已保存过明暗主题偏好。
 *
 * @param marker 主动选择标记：Y 已选择；N 仅保存过其它外观设置；无标记为旧版数据
 * @param themeSettings 本地主题设置缓存
 * @returns 是否已有主题偏好
 */
export function hasSavedThemePreference(marker: unknown, themeSettings: unknown): boolean {
  if (marker === 'Y') return true;
  if (marker === 'N') return false;
  const scheme = getFieldValue(themeSettings, 'themeScheme');
  return scheme === 'light' || scheme === 'dark' || scheme === 'auto';
}

/**
 * 读取站点默认主题，仅在用户没有已保存偏好时应用；读取或解析失败静默返回 null。
 *
 * @param request 发起设置读取请求
 * @param hasPreference 用户是否已有主题偏好（响应返回后再判断，避免覆盖期间的用户选择）
 * @param apply 应用默认主题（仅内存，不持久化）
 * @returns 实际应用的默认主题；未应用时返回 null
 */
export async function applySkinDefaultTheme(
  request: () => Promise<unknown>,
  hasPreference: () => boolean,
  apply: (mode: UnionKey.ThemeScheme) => void
): Promise<UnionKey.ThemeScheme | null> {
  try {
    const mode = resolveDefaultTheme(await request());
    if (!mode || hasPreference()) return null;
    apply(mode);
    return mode;
  } catch {
    return null;
  }
}
