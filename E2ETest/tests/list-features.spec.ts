import { expect, test } from '@playwright/test';
import { entityPath, fieldValue } from './helpers';

test.describe('列表能力', () => {
  test('列设置隐藏列并持久化', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.el-table__header').getByText('昵称').first()).toBeVisible();

    await page.getByRole('button', { name: '列设置' }).click();
    const row = page.locator('.column-setting-row').filter({ hasText: '昵称' }).first();
    await row.locator('.el-checkbox').click();
    await page.keyboard.press('Escape');

    await expect(page.locator('.el-table__header').getByText('昵称')).toHaveCount(0);

    // 刷新后偏好仍在
    await page.reload();
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.el-table__header').getByText('昵称')).toHaveCount(0);

    // 恢复默认
    await page.getByRole('button', { name: '列设置' }).click();
    await page.getByRole('button', { name: '恢复默认' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.el-table__header').getByText('昵称').first()).toBeVisible();
  });

  test('图表弹窗可打开', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '图表' }).click();
    const dialog = page.locator('.el-dialog:visible').filter({ hasText: '图表' });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    // 无图表数据时展示空状态，有数据时渲染 echarts 容器
    await expect(dialog.locator('.el-empty, .chart-panel').first()).toBeVisible({ timeout: 20_000 });
  });

  test('批量删除按钮按选中态启停并二次确认', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    const batchButton = page.getByRole('button', { name: /批量删除/ }).first();
    await expect(batchButton).toBeDisabled();

    const firstCheckbox = page.locator('.el-table__body .el-checkbox').first();
    if (await firstCheckbox.count()) {
      await firstCheckbox.click();
      await expect(batchButton).toBeEnabled();
      await batchButton.click();
      const confirm = page.locator('.el-message-box');
      await expect(confirm).toBeVisible({ timeout: 10_000 });
      // 取消，不实际删除真实用户
      await confirm.locator('.el-button').first().click();
      await expect(confirm).toBeHidden({ timeout: 10_000 });
    }
  });

  test('用户列表默认主键降序并支持进入详情', async ({ page }) => {
    const sortRequest = page.waitForRequest(
      request => request.url().includes('/api/Admin/User') && request.url().includes('sort=Id') && request.url().includes('desc=true'),
      { timeout: 30_000 }
    );
    await page.goto('/Admin/User');
    await sortRequest;
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    const firstRow = page.locator('.el-table__body tr').first();
    await firstRow.getByRole('button', { name: '详情' }).click();
    await expect(page.locator('.user-detail')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('基本信息').first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: '返回' }).first().click();
    await expect(page).toHaveURL(/\/Admin\/User(\?|$)/, { timeout: 20_000 });
  });

  test('接口数据可通过 API 读取（健康检查）', async ({ request }) => {
    const response = await request.get(`${entityPath}?pageIndex=1&pageSize=1`);
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(fieldValue(body, 'code')).toBe(0);
    expect(Array.isArray(fieldValue(body, 'data'))).toBe(true);
  });
});
