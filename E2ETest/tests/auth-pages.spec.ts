import { expect, test } from '@playwright/test';

test.describe('认证页面', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('注册页展示注册方式且空提交被拦截', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/login/register');
    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });

    // 账号密码/手机/邮箱三种注册方式（按后端能力开关渲染，至少一种）
    await expect(page.locator('.el-radio-button').first()).toBeVisible();

    await page.getByRole('button', { name: '注册账号' }).click();
    await expect(page.locator('.el-message--warning').first()).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('找回密码页发送验证码需先填写账号', async ({ page }) => {
    await page.goto('/login/reset-pwd');
    await expect(page.locator('form').first()).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '获取验证码' }).click();
    await expect(page.locator('.el-message--warning').first()).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/login\/reset-pwd/);
  });

  test('激活页可加载并校验验证码', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/activate');
    await expect(page.locator('.activate-page')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('input')).not.toHaveCount(0);

    await page.getByRole('button', { name: '激活', exact: true }).click();
    await expect(page.locator('.el-message--warning').first()).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('个人中心', () => {
  test('个人资料页加载并可保存', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.locator('.profile-page')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.profile-header')).toBeVisible();
    await expect(page.getByRole('button', { name: '保存' })).toBeVisible();
  });

  test('安全中心展示联系方式、密码、MFA 与注销入口', async ({ page }) => {
    await page.goto('/profile/security');
    await expect(page.locator('.security-page')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('联系方式验证').first()).toBeVisible();
    await expect(page.getByText('修改密码').first()).toBeVisible();
    await expect(page.getByText('双重验证（MFA）').first()).toBeVisible();
    await expect(page.getByText('注销账号').first()).toBeVisible();
  });
});
