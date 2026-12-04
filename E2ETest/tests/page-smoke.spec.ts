import { expect, test, type ConsoleMessage } from '@playwright/test';

interface PageCase {
  path: string;
  /** 页面就绪标记，不写文案，避免界面语言变化导致误判 */
  ready: string;
}

/** 菜单中已配置且后端可用的页面（2026-12 快照） */
const pages: PageCase[] = [
  { path: '/workbench', ready: '.workbench' },
  { path: '/Admin/Parameter', ready: '.entity-list' },
  { path: '/Admin/SmsConfig', ready: '.settings-page' },
  { path: '/Admin/MailConfig', ready: '.settings-page' },
  { path: '/Admin/User', ready: '.entity-list' },
  { path: '/Admin/Role', ready: '.entity-list' },
  { path: '/Admin/Department', ready: '.entity-list' },
  { path: '/Admin/Menu', ready: '.entity-list' },
  { path: '/Admin/Log', ready: '.entity-list' },
  { path: '/Admin/Cube', ready: '.settings-page' },
  { path: '/Admin/Db', ready: '.db-page' },
  { path: '/Admin/Lov', ready: '.lov-page' },
  { path: '/Cube/App', ready: '.entity-list' },
  { path: '/Cube/Area', ready: '.entity-list' },
  { path: '/Cube/Attachment', ready: '.entity-list' },
  { path: '/Cube/CronJob', ready: '.entity-list' },
  { path: '/Cube/PrincipalAgent', ready: '.entity-list' },
  { path: '/Cube/Widget', ready: '.widget-admin' }
];

/** 与页面功能无关的浏览器噪音（扩展注入、可选资源、长连接） */
const ignoredConsolePatterns = [
  /favicon/i,
  /ResizeObserver loop/i,
  /Failed to load resource/i,
  /status of 4\d\d/i,
  /Notify\/Stream/i,
  /net::ERR/i,
  /EventSource/i
];

test.describe.configure({ timeout: 120_000 });

test.describe('全站页面冒烟', () => {
  for (const item of pages) {
    test(`页面可访问且无脚本错误：${item.path}`, async ({ page }) => {
      const scriptErrors: string[] = [];
      const serverErrors: string[] = [];

      page.on('pageerror', error => scriptErrors.push(`pageerror: ${error.message}`));
      page.on('console', (message: ConsoleMessage) => {
        if (message.type() !== 'error') return;
        if (ignoredConsolePatterns.some(pattern => pattern.test(message.text()))) return;
        scriptErrors.push(`console: ${message.text()}`);
      });
      page.on('response', response => {
        if (response.status() >= 500 && response.url().includes('/api/')) {
          serverErrors.push(`${response.status()} ${response.url()}`);
        }
      });

      await page.goto(item.path, { waitUntil: 'domcontentloaded' });
      // 就绪标记即代表路由已解析到目标页面；SPA 回落到 404 页时不会出现这些标记
      await expect(page.locator(item.ready).first()).toBeVisible({ timeout: 60_000 });

      expect(scriptErrors, `控制台/脚本错误：\n${scriptErrors.join('\n')}`).toEqual([]);
      expect(serverErrors, `接口 5xx：\n${serverErrors.join('\n')}`).toEqual([]);
    });
  }
});
