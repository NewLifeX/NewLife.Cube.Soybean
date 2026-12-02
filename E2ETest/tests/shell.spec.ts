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
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const trigger = page.locator('.ai-assistant__trigger');
    test.skip((await trigger.count()) === 0, '当前站点未开启 AI 助手');

    await trigger.click();
    await expect(page.locator('.ai-assistant__panel')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.ai-assistant__panel textarea').first()).toBeVisible();
  });
});
