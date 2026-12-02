/**
 * 语言链路（对齐魔方第三代前端口径）。
 *
 * 启动顺序：`?lang=` → localStorage → 站点 `language.current` → 浏览器语言
 * → 站点/租户默认 → 英文；语言选择只存 localStorage 与 URL，不写服务端 Cookie，
 * 请求通过 `Accept-Language` 头传递。
 */

/** 语言元数据 */
export interface LanguageMeta {
  /** BCP-47 标签（zh-CN / en-US …） */
  key: string;
  /** 本地化显示名 */
  label: string;
  /** 文字方向 */
  dir: 'ltr' | 'rtl';
}

/** 11 种与魔方皮肤对齐的常用语言 */
export const LANGUAGE_CATALOG: LanguageMeta[] = [
  { key: 'zh-CN', label: '简体中文', dir: 'ltr' },
  { key: 'zh-TW', label: '繁體中文', dir: 'ltr' },
  { key: 'en-US', label: 'English', dir: 'ltr' },
  { key: 'es-ES', label: 'Español', dir: 'ltr' },
  { key: 'de-DE', label: 'Deutsch', dir: 'ltr' },
  { key: 'ja-JP', label: '日本語', dir: 'ltr' },
  { key: 'fr-FR', label: 'Français', dir: 'ltr' },
  { key: 'pt-PT', label: 'Português', dir: 'ltr' },
  { key: 'ru-RU', label: 'Русский', dir: 'ltr' },
  { key: 'ko-KR', label: '한국어', dir: 'ltr' },
  { key: 'ar-SA', label: 'العربية', dir: 'rtl' }
];

/** 从语言标签取主语言（zh-CN → zh） */
export function primaryLanguage(tag: string | undefined | null): string {
  return String(tag ?? '')
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
}

/**
 * 把任意语言标签归一到候选语言列表中的一项（大小写不敏感，支持主语言回退）
 *
 * @param tag 语言标签
 * @param supported 可选语言
 * @returns 命中的语言；不支持返回空串
 */
export function normalizeLanguage(tag: string | undefined | null, supported: string[]): string {
  const text = String(tag ?? '')
    .trim()
    .replace('_', '-');
  if (!text) return '';

  const exact = supported.find(item => item.toLowerCase() === text.toLowerCase());
  if (exact) return exact;

  const primary = primaryLanguage(text);
  return supported.find(item => primaryLanguage(item) === primary) ?? '';
}

/** 浏览器首选语言列表 */
export function browserLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  const list = navigator.languages?.length ? [...navigator.languages] : [];
  if (navigator.language && !list.includes(navigator.language)) list.push(navigator.language);
  return list;
}

/** 语言链路输入 */
export interface LanguageChainInput {
  /** URL ?lang= */
  query?: string;
  /** localStorage 语言 */
  stored?: string;
  /** 站点当前语言（language.current） */
  siteCurrent?: string;
  /** 浏览器语言（缺省取 navigator） */
  browser?: string[];
  /** 站点/租户默认语言 */
  siteDefault?: string;
  /** 可选择语言（后端清单 ∩ 前端翻译） */
  supported: string[];
  /** 是否锁定（锁定后强制当前语言） */
  locked?: boolean;
  /** 锁定时的强制语言 */
  lockedLanguage?: string;
}

/**
 * 解析启动语言
 *
 * @param input 语言链路输入
 * @returns 语言标签与来源
 */
export function resolveLanguage(input: LanguageChainInput): { language: string; source: string } {
  const supported = input.supported.length ? input.supported : ['zh-CN', 'en-US'];
  const candidates: Array<[string, string | undefined]> = [
    ['query', input.query],
    ['storage', input.stored],
    ['site', input.siteCurrent],
    ...(input.browser ?? browserLanguages()).map((tag): [string, string] => ['browser', tag]),
    ['site-default', input.siteDefault],
    ['fallback', 'en-US']
  ];

  for (const [source, tag] of candidates) {
    const hit = normalizeLanguage(tag, supported);
    if (hit) {
      if (input.locked && input.lockedLanguage) {
        const forced = normalizeLanguage(input.lockedLanguage, supported);
        if (forced) return { language: forced, source: 'locked' };
      }
      return { language: hit, source };
    }
  }

  return { language: supported[0], source: 'fallback' };
}

/** 语言是否从右到左 */
export function isRtl(language: string): boolean {
  return /^(ar|he|fa|ur)(-|$)/i.test(language);
}

/** 取语言的显示名，未收录时返回标签本身 */
export function languageLabel(language: string): string {
  return LANGUAGE_CATALOG.find(item => item.key.toLowerCase() === language.toLowerCase())?.label ?? language;
}

/** 从后端语言清单中挑选前端已翻译的语言 */
export function intersectLanguages(serverLanguages: string[] | undefined | null, translated: string[]): string[] {
  if (!serverLanguages?.length) return [...translated];
  const result: string[] = [];
  for (const item of serverLanguages) {
    const hit = normalizeLanguage(item, translated);
    if (hit && !result.includes(hit)) result.push(hit);
  }
  return result.length ? result : [...translated];
}

/**
 * 把语言写入 `<html lang/dir>` 与 `document.title`
 *
 * @param language 语言标签
 * @param title 可选的页面标题
 */
export function applyLanguageToDocument(language: string, title?: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = isRtl(language) ? 'rtl' : 'ltr';
  if (title) document.title = title;
}
