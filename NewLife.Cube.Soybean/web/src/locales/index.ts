import type { App } from 'vue';
import { createI18n } from 'vue-i18n';
import { localStg } from '@/utils/storage';
import { applyLanguageToDocument } from '@/shared/site-language';
import messages from './locale';

const i18n = createI18n({
  locale: localStg.get('lang') || 'zh-CN',
  fallbackLocale: 'en',
  messages,
  legacy: false
});

/**
 * Setup plugin i18n
 *
 * @param app
 */
export function setupI18n(app: App) {
  app.use(i18n);
  // 首屏同步 <html lang/dir>，RTL 语言（ar/he/fa/ur）由 CSS 逻辑属性接管
  applyLanguageToDocument(i18n.global.locale.value);
}

export const $t = i18n.global.t as App.I18n.$T;

export function setLocale(locale: App.I18n.LangType) {
  i18n.global.locale.value = locale;
  applyLanguageToDocument(locale);
}
