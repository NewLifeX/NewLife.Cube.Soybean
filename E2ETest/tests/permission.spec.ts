import { expect, test } from '@playwright/test';

test.describe('匿名访问与登录态', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('匿名访问业务页面跳转登录页并带回跳地址', async ({ page }) => {
    await page.goto('/Admin/User');

    await expect(page).toHaveURL(/\/login/);
    expect(decodeURIComponent(page.url())).toContain('/Admin/User');
  });

  test('匿名调用菜单接口被拒绝', async ({ request }) => {
    // 后端对匿名请求 302 跳登录页；禁止自动跟随重定向，避免最终拿到登录页的 200
    const response = await request.get('/Cube/MenuTree', { maxRedirects: 0 });

    expect([302, 401, 403]).toContain(response.status());
  });
});

test('登录后侧边栏展示后端下发菜单', async ({ page }) => {
  await page.goto('/workbench');
  await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

  // 不再依赖已下线的演示 Area（测试中心/字段类型测试）：展开系统管理后断言其后端菜单子项
  const menu = page.locator('.el-menu').first();
  await expect(menu.getByText('系统管理', { exact: true })).toBeVisible({ timeout: 30_000 });
  await menu.getByText('系统管理', { exact: true }).click();
  await expect(menu.getByText('用户', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(menu.getByText('角色', { exact: true })).toBeVisible();
});
