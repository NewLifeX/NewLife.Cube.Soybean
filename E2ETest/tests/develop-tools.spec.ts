import { expect, test, type Page } from '@playwright/test';

async function openDevelopAction(page: Page, label: string) {
  await page.goto('/Admin/Parameter');
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
  const menu = page.locator('.el-dropdown-menu:visible');
  await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: '高级' }).click();
  await expect(menu).toBeVisible();
  await menu.locator('.el-dropdown-menu__item').filter({ hasText: new RegExp(`^${label}$`) }).click();
  await expect(menu).toHaveCount(0);
  const box = page.locator('.el-message-box');
  await expect(box).toBeVisible();
  return box;
}

async function cancelBox(page: Page, box: import('@playwright/test').Locator) {
  await box.locator('.el-message-box__btns .el-button').first().click();
  await expect(box).toBeHidden();
}

test.describe('清空表 / 备份 / 还原入口', () => {
  test('开发工具四项均有二次确认，取消不执行', async ({ page }) => {
    let box = await openDevelopAction(page, '备份');
    await expect(box).toContainText('确认备份当前数据表吗？');
    await cancelBox(page, box);

    box = await openDevelopAction(page, '备份导出');
    await expect(box).toContainText('确认备份当前数据表吗？');
    await cancelBox(page, box);

    box = await openDevelopAction(page, '恢复');
    await expect(box).toContainText('确认从服务器最新备份恢复该表吗？');
    await cancelBox(page, box);

    box = await openDevelopAction(page, '清空数据表');
    await expect(box).toContainText('请输入实体名 Parameter 以确认');
    await box.locator('input').fill('wrong-name');
    await box.locator('.el-message-box__btns .el-button--primary').click();
    await expect(box.locator('.el-message-box__errormsg')).toBeVisible();
    await cancelBox(page, box);
  });
});
