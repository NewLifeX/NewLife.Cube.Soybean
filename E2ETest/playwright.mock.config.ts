import { defineConfig, devices } from '@playwright/test';

/**
 * 纯前端 mock E2E：不启动后端、不读取真实登录会话。
 *
 * 前端 Vite 服务由测试文件在随机端口启动，所有接口请求由 Playwright 路由拦截；
 * 未登记的接口与外部网络请求一律显式失败。
 */
export default defineConfig({
  testDir: './tests-mock',
  outputDir: './test-results/mock',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    headless: true,
    ignoreHTTPSErrors: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  }
});
