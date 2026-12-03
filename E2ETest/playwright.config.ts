import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 7126);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './tests/global-setup.ts',
  use: {
    baseURL,
    ignoreHTTPSErrors: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 60_000
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: './.auth/admin.json'
      }
    }
  ],
  // 需先构建：web 端 pnpm build（生成 wwwroot），再 dotnet build（把 wwwroot 嵌入 DLL）
  webServer: process.env.E2E_NO_WEBSERVER
    ? undefined
    : {
        command: `dotnet SoybeanUserCenter.dll --urls ${baseURL}`,
        cwd: '../Bin/UserCenter',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: { ASPNETCORE_ENVIRONMENT: 'Development' }
      }
});
