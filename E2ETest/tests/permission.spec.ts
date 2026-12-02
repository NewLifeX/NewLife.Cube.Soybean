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

  await expect(page.getByText('系统管理').first()).toBeVisible({ timeout: 30_000 });

  // 多级菜单默认折叠：先展开“测试中心”，再断言其下“字段类型测试”
  const child = page.getByText('字段类型测试').first();
  if (!(await child.isVisible())) await page.getByText('测试中心').first().click();
  await expect(child).toBeVisible({ timeout: 10_000 });
});
