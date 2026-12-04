import { expect, test } from '@playwright/test';

test.describe('应用外壳', () => {
  test('菜单搜索支持拼音命中并跳转', async ({ page }) => {
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await page.locator('.menu-search-trigger').first().click();
    const input = page.locator('.menu-search-input input').first();
    await expect(input).toBeVisible({ timeout: 10_000 });
    await input.fill('yonghu');

    const result = page.locator('.search-modal').getByText('用户').first();
    await expect(result).toBeVisible({ timeout: 10_000 });

    await input.press('Enter');
    await expect(page).toHaveURL(/\/Admin\/User/i, { timeout: 20_000 });
  });

  test('侧栏叶子菜单图标按语义区分', async ({ page }) => {
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const menu = page.locator('.el-menu').first();
    await expect(menu.getByText('系统管理', { exact: true })).toBeVisible();
    // 展开两个根菜单，叶子项才会渲染
    await menu.getByText('系统管理', { exact: true }).click();
    await menu.getByText('魔方管理', { exact: true }).click();

    const icons = await menu.locator('.el-menu-item[data-menu-icon]').evaluateAll((items) =>
      items.map((el) => ({
        label: (el.textContent || '').trim(),
        name: el.getAttribute('data-menu-icon') || '',
      })),
    );

    expect(icons.length).toBeGreaterThanOrEqual(10);
    const missing = icons.filter((item) => !item.name).map((item) => item.label);
    expect(missing, `缺少图标的菜单：${missing.join('、')}`).toEqual([]);
    const distinct = new Set(icons.map((item) => item.name)).size;
    expect(distinct).toBeGreaterThanOrEqual(Math.ceil(icons.length / 2));
  });

  test('通知铃铛可打开并优雅降级', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await page.locator('.notification-bell').click();
    await expect(page.locator('.notice-panel')).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('用户菜单提供个人中心、安全中心与退出', async ({ page }) => {
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await page.locator('.user-menu-trigger').first().click();
    await expect(page.getByText('个人资料').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('安全中心').first()).toBeVisible();
    await expect(page.getByText('退出登录').first()).toBeVisible();
  });

  test('AI 助手在系统开启时可用', async ({ page }) => {
    // 演示库默认关闭 AI，这里只覆盖 AI 配置接口，验证开关打开时的浮窗与输入框
    await page.route('**/Cube/GetAiConfig*', async route => {
      const response = await route.fetch();
      const json = await response.json();
      const body = json?.data && typeof json.data === 'object' ? json : { data: json };
      body.data.AISwitch = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const trigger = page.locator('.ai-assistant__trigger');
    await expect(trigger).toBeVisible({ timeout: 10_000 });
    await trigger.click();
    await expect(page.locator('.ai-assistant__panel')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.ai-assistant__panel textarea').first()).toBeVisible();
  });
});
