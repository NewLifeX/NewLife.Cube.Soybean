import { expect, test, type Page } from '@playwright/test';

/** 切换语言会刷新页面以重新拉取后端菜单与元数据 */
async function switchLanguage(page: Page, label: string) {
  await page.locator('.lang-switch').click();
  const reload = page.waitForEvent('load', { timeout: 30_000 });
  await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').filter({ hasText: label }).click();
  await reload;
}

test.describe('多语言即时切换', () => {
  test('切英文后 html lang、侧栏与列头文案变化，切回中文恢复', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByText('系统管理').first()).toBeVisible();

    await switchLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    // 菜单分组名是管理员可编辑的后端库值，缺词条时会原样返回；这里断言稳定翻译的叶子菜单
    await expect(page.getByRole('menuitem', { name: 'User', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('menuitem', { name: '用户', exact: true })).toHaveCount(0);
    await expect(page.locator('.el-table__header').getByText('Gender', { exact: true })).toBeVisible();
    await expect(page.locator('.el-table__header').getByText('性别')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();

    await switchLanguage(page, '简体中文');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByRole('menuitem', { name: '用户', exact: true }).first()).toBeVisible();
    await expect(page.locator('.el-table__header').getByText('性别', { exact: true })).toBeVisible();
  });
});
