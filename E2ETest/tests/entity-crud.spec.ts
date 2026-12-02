import { expect, test } from '@playwright/test';
import { deleteTestFields, fieldValue, searchKeyword, waitForRow } from './helpers';

const pagePath = '/Test/TestField';

function uniqueName() {
  return `E2E_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/** 未分类字段单独成组（基础信息），必填字段在“基本信息”页签，默认选中页签只有编号 */
async function openBasicInfoTab(dialog: import('@playwright/test').Locator) {
  const tab = dialog.locator('.el-tabs__item').filter({ hasText: /^基本信息$/ });
  if (await tab.count()) await tab.first().click();
}

function shortTextInput(dialog: import('@playwright/test').Locator) {
  return dialog.locator('.el-form-item').filter({ hasText: '短文本' }).locator('input').first();
}

test.describe('字段类型实体 CRUD', () => {
  test('新增 → 刷新可查 → 编辑 → 删除（真实落库）', async ({ page }) => {
    const name = uniqueName();
    const renamed = `${name}_R`;

    try {
      await page.goto(pagePath);
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

      // 新增
      await page.getByRole('button', { name: '新增' }).click();
      const dialog = page.locator('.el-dialog:visible');
      await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
      await openBasicInfoTab(dialog);
      await shortTextInput(dialog).fill(name);
      await dialog.locator('.el-dialog__footer .el-button--primary').click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });

      // 回查接口确认落库
      const created = await waitForRow(page, name);
      expect(created, '新增后接口应能查到记录').toBeTruthy();

      // 刷新页面再搜索，确认不是内存态
      await page.reload();
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await searchKeyword(page, name);
      const row = page.locator('.el-table__body tr', { hasText: name }).first();
      await expect(row).toBeVisible({ timeout: 30_000 });

      // 编辑
      await row.getByRole('button', { name: '编辑' }).click();
      const editDialog = page.locator('.el-dialog:visible');
      await expect(editDialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
      await openBasicInfoTab(editDialog);
      await expect(shortTextInput(editDialog)).toHaveValue(name);
      await shortTextInput(editDialog).fill(renamed);
      await editDialog.locator('.el-dialog__footer .el-button--primary').click();
      await expect(editDialog).toBeHidden({ timeout: 30_000 });

      const updated = await waitForRow(page, renamed);
      expect(updated, '编辑后接口应能查到新名称').toBeTruthy();
      expect(String(fieldValue(updated!, 'ShortText'))).toBe(renamed);

      // 删除
      await page.reload();
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await searchKeyword(page, renamed);
      const renamedRow = page.locator('.el-table__body tr', { hasText: renamed }).first();
      await expect(renamedRow).toBeVisible({ timeout: 30_000 });
      await renamedRow.getByRole('button', { name: '删除' }).click();

      const confirm = page.locator('.el-message-box');
      await expect(confirm).toBeVisible({ timeout: 10_000 });
      const id = fieldValue(created!, 'Id');
      const [deleteResponse] = await Promise.all([
        page.waitForResponse(
          response => response.url().includes(`${pagePath.replace(/^\//, '/api/')}/`) && response.request().method() === 'DELETE',
          { timeout: 20_000 }
        ),
        confirm.locator('.el-button--primary').click()
      ]);
      expect(deleteResponse.ok()).toBeTruthy();

      await expect
        .poll(
          async () => {
            const rows = await page.request.get(`/api/Test/TestField?pageIndex=1&pageSize=50&q=${encodeURIComponent(renamed)}`);
            const body = await rows.json();
            const data = fieldValue(body, 'data');
            return (Array.isArray(data) ? data : []).some(
              (item: Record<string, unknown>) => String(fieldValue(item, 'Id')) === String(id)
            );
          },
          { timeout: 20_000 }
        )
        .toBe(false);
    } finally {
      await deleteTestFields(page, name).catch(() => undefined);
      await deleteTestFields(page, renamed).catch(() => undefined);
    }
  });

  test('必填项为空时提交被拦截并提示', async ({ page }) => {
    await page.goto(pagePath);
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });

    await dialog.locator('.el-dialog__footer .el-button--primary').click();

    const error = dialog.locator('.el-form-item__error').filter({ hasText: '短文本' });
    await expect(error).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toBeVisible();

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
  });

  test('搜索不存在的关键字显示空状态而不是白屏', async ({ page }) => {
    await page.goto(pagePath);
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await searchKeyword(page, `__no_such_record_${Date.now()}`);

    await expect(page.locator('.el-table__empty-block, .el-empty').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.entity-list')).toBeVisible();
  });
});
