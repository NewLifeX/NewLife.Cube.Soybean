import { expect, test } from '@playwright/test';

const pagePath = '/Test/TestField';

test('新增表单按字段元数据渲染多种控件', async ({ page }) => {
  await page.goto(pagePath);
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('.el-dialog:visible');
  const form = dialog.locator('.entity-form');
  await expect(form).toBeVisible({ timeout: 20_000 });

  // 字段分类 > 1 时按页签分组
  expect(await form.locator('.el-tabs__item').count()).toBeGreaterThanOrEqual(2);

  // 未分类字段单独成组，业务字段在“基本信息”页签
  await form.locator('.el-tabs__item').filter({ hasText: /^基本信息$/ }).first().click();

  // 短文本：普通输入
  const shortText = form.locator('.el-form-item').filter({ hasText: '短文本' }).locator('input').first();
  await expect(shortText).toBeVisible();

  // 长文本：多行文本域（Length >= 300）
  await expect(form.locator('.el-form-item').filter({ hasText: '长文本' }).locator('textarea').first()).toBeAttached();

  // 布尔：开关
  await expect(form.locator('.el-form-item').filter({ hasText: '启用' }).locator('.el-switch').first()).toBeAttached();

  // 枚举/值集：下拉框
  await expect(form.locator('.el-form-item').filter({ hasText: '种类' }).locator('.el-select').first()).toBeAttached();

  // 图片：上传控件 + 预览
  await expect(form.locator('.file-uploader').first()).toBeAttached();

  await dialog.locator('.el-dialog__footer .el-button').first().click();
  await expect(dialog).toBeHidden({ timeout: 10_000 });
});
