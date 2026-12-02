import { expect, test } from '@playwright/test';

test.describe('表单控件', () => {
  test('新增表单默认选中可编辑页签（FIX-001）', async ({ page }) => {
    await page.goto('/Test/TestField');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });

    const activeTab = dialog.locator('.el-tabs__item.is-active').first();
    await expect(activeTab).toContainText('基本信息');

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
  });

  test('高级控件按 ItemType 渲染', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto('/Test/TestField');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('.el-dialog:visible');
    const form = dialog.locator('.entity-form');
    await expect(form).toBeVisible({ timeout: 20_000 });

    // 高级控件页签
    await form.locator('.el-tabs__item').filter({ hasText: '高级控件' }).first().click();

    // 附件/头像上传
    await expect(form.locator('.file-uploader')).not.toHaveCount(0);
    // JSON 编辑器（文本域 + 格式化按钮）
    await expect(form.locator('.json-field').first()).toBeVisible();
    // HTML 富文本（contenteditable）
    await expect(form.locator('.rich-editor__body').first()).toBeAttached();
    // Markdown 文本域
    await expect(form.locator('.markdown-editor textarea').first()).toBeAttached();
    // 颜色选择器
    await expect(form.locator('.el-color-picker').first()).toBeAttached();

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('表单页路由 Add 打开新增弹窗', async ({ page }) => {
    await page.goto('/Test/TestField/Add');
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 30_000 });

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(page).toHaveURL(/\/Test\/TestField(\?|$)/, { timeout: 20_000 });
  });
});
