import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('登录', () => {
  test('登录页加载并展示用户名与密码输入', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/login');

    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });
    await expect(form.locator('input').first()).toBeVisible();
    await expect(form.locator('input[type="password"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('空表单提交触发表单校验', async ({ page }) => {
    await page.goto('/login');

    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });

    await form.locator('button.el-button--primary').first().click();

    await expect(form.locator('.el-form-item__error').first()).toBeVisible();
    expect(await form.locator('.el-form-item__error').count()).toBeGreaterThanOrEqual(2);
  });

  test('错误密码给出错误提示且停留在登录页', async ({ page }) => {
    await page.goto('/login');

    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });

    await form.locator('input').first().fill(process.env.E2E_ADMIN_USER || 'admin');
    await form.locator('input[type="password"]').fill(`wrong_${Date.now()}`);
    await form.locator('button.el-button--primary').first().click();

    await expect(page.locator('.el-message--error').first()).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test('正确凭据登录后进入工作台', async ({ page }) => {
    await page.goto('/login');

    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });

    await form.locator('input').first().fill(process.env.E2E_ADMIN_USER || 'admin');
    await form.locator('input[type="password"]').fill(process.env.E2E_ADMIN_PASS || 'admin');
    await form.locator('button.el-button--primary').first().click();

    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await expect(page).not.toHaveURL(/\/login/);
  });
});
