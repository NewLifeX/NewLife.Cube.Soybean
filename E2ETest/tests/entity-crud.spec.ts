import { expect, test, type Locator, type Page } from '@playwright/test';
import { deleteRows, fieldValue, getEntityRows, nameField, searchKeyword, waitForRow } from './helpers';

const pagePath = '/Admin/Parameter';

function uniqueName() {
  return `E2E_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/** 后端按字段分类拆页签：未分类字段归入“基础信息”，Category=扩展 的字段归入“扩展信息” */
async function openTab(dialog: Locator, label: '基础信息' | '扩展信息') {
  const tab = dialog.locator('.el-tabs__item').filter({ hasText: new RegExp(`^${label}$`) }).first();
  if (await tab.count()) await tab.click();
}

/** 按表单项标签定位（标签文本位于项首，用锚定正则避免“名称/用户名称”之类误匹配） */
function formItem(scope: Locator, label: string) {
  return scope.locator('.el-form-item').filter({ hasText: new RegExp(`^${label}`) }).first();
}

/** 种类是 ParameterKinds 枚举下拉框，必填 */
async function pickKind(page: Page, dialog: Locator) {
  await formItem(dialog, '种类').locator('.el-select').first().click();
  const option = page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item')
    .filter({ hasText: /^普通$/ })
    .first();
  await expect(option).toBeVisible({ timeout: 10_000 });
  await option.click();
}

test.describe('字段类型实体 CRUD', () => {
  test('新增 → 刷新可查 → 编辑 → 删除（真实落库）', async ({ page }) => {
    const name = uniqueName();
    const renamed = `${name}_R`;

    try {
      await page.goto(pagePath);
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

      // 新增（名称、种类必填，扩展字段 Ex1~Ex3 在后端元数据中为必填）
      await page.getByRole('button', { name: '新增' }).click();
      const dialog = page.locator('.el-dialog:visible');
      await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
      await openTab(dialog, '基础信息');
      await formItem(dialog, '名称').locator('input').first().fill(name);
      await pickKind(page, dialog);
      await openTab(dialog, '扩展信息');
      for (const label of ['扩展1', '扩展2', '扩展3']) {
        await formItem(dialog, label).locator('input').first().fill('0');
      }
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
      await openTab(editDialog, '基础信息');
      const nameInput = formItem(editDialog, '名称').locator('input').first();
      await expect(nameInput).toHaveValue(name);
      await nameInput.fill(renamed);
      await editDialog.locator('.el-dialog__footer .el-button--primary').click();
      await expect(editDialog).toBeHidden({ timeout: 30_000 });

      const updated = await waitForRow(page, renamed);
      expect(updated, '编辑后接口应能查到新名称').toBeTruthy();
      expect(String(fieldValue(updated!, nameField))).toBe(renamed);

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
            const rows = await getEntityRows(page, renamed);
            return rows.some((item: Record<string, unknown>) => String(fieldValue(item, 'Id')) === String(id));
          },
          { timeout: 20_000 }
        )
        .toBe(false);
    } finally {
      await deleteRows(page, name).catch(() => undefined);
      await deleteRows(page, renamed).catch(() => undefined);
    }
  });

  test('必填项为空时提交被拦截并提示', async ({ page }) => {
    await page.goto(pagePath);
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });

    await dialog.locator('.el-dialog__footer .el-button--primary').click();

    // 名称、种类均必填，校验失败后自动切到首个错误字段所在页签
    await expect(dialog.locator('.el-form-item__error').filter({ hasText: '名称' })).toBeVisible({ timeout: 10_000 });
    await expect(dialog.locator('.el-form-item__error').filter({ hasText: '种类' })).toBeVisible();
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
