import { expect, test, type APIRequestContext } from '@playwright/test';

let ctx: APIRequestContext;

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  await ctx.post('/api/Admin/Index/ResetWidgetLayout');
});

test.afterAll(async () => {
  await ctx.post('/api/Admin/Index/ResetWidgetLayout');
  await ctx.dispose();
});

test.describe('工作台布局保存', () => {
  test('隐藏卡片并保存后持久化，可恢复与重置', async ({ page }) => {
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const profileCard = page.locator('.workbench__card').filter({ hasText: '个人信息' }).first();
    await expect(profileCard).toBeVisible();

    // 隐藏个人信息卡并保存
    await page.getByRole('button', { name: '调整布局' }).click();
    await profileCard.getByRole('button', { name: '隐藏' }).click();
    await expect(page.locator('.workbench__hidden')).toContainText('个人信息');
    const saveWait = page.waitForResponse(
      res => res.url().includes('WidgetLayout') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '保存布局' }).click();
    await saveWait;
    await expect(page.getByText('布局已保存')).toBeVisible();

    // 刷新后保持隐藏
    await page.reload();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.workbench__card').filter({ hasText: '个人信息' })).toHaveCount(0);

    // 从已隐藏恢复并保存
    await page.getByRole('button', { name: '调整布局' }).click();
    const hiddenTag = page.locator('.workbench__hidden .el-tag').filter({ hasText: '个人信息' }).first();
    await hiddenTag.locator('.el-tag__close').click();
    const restoreWait = page.waitForResponse(
      res => res.url().includes('WidgetLayout') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '保存布局' }).click();
    await restoreWait;
    await page.reload();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.workbench__card').filter({ hasText: '个人信息' })).toBeVisible();

    // 恢复默认布局
    await page.getByRole('button', { name: '调整布局' }).click();
    const resetWait = page.waitForResponse(
      res => res.url().includes('WidgetLayout') && res.request().method() !== 'GET',
    );
    await page.getByRole('button', { name: '恢复默认' }).click();
    await resetWait;
    await page.reload();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.workbench__card').filter({ hasText: '个人信息' })).toBeVisible();
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();
  });
});
