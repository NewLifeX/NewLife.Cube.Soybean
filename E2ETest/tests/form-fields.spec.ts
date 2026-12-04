import { expect, test, type Locator } from '@playwright/test';

/** 后端按字段分类拆页签：未分类字段归入“基础信息”，Category=扩展 的字段归入“扩展信息” */
function formItem(scope: Locator, label: string) {
  return scope.locator('.el-form-item').filter({ hasText: new RegExp(`^${label}`) }).first();
}

async function openAdd(page: import('@playwright/test').Page, pagePath: string) {
  await page.goto(pagePath);
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('.el-dialog:visible');
  const form = dialog.locator('.entity-form');
  await expect(form).toBeVisible({ timeout: 20_000 });
  return { dialog, form };
}

test('新增表单按字段元数据渲染基础控件', async ({ page }) => {
  const { dialog, form } = await openAdd(page, '/Admin/Parameter');

  // 字段分类 > 1 时按页签分组
  expect(await form.locator('.el-tabs__item').count()).toBeGreaterThanOrEqual(2);

  // 未分类字段单独成组，业务字段在“基础信息”页签
  await form.locator('.el-tabs__item').filter({ hasText: /^基础信息$/ }).first().click();

  // 短文本：普通输入
  await expect(formItem(form, '名称').locator('input').first()).toBeVisible();

  // 长文本：多行文本域（itemType=textarea）
  await expect(formItem(form, '长数值').locator('textarea').first()).toBeAttached();

  // 布尔：开关
  await expect(formItem(form, '启用').locator('.el-switch').first()).toBeAttached();

  // 枚举/值集：下拉框
  await expect(formItem(form, '种类').locator('.el-select').first()).toBeAttached();

  await dialog.locator('.el-dialog__footer .el-button').first().click();
  await expect(dialog).toBeHidden({ timeout: 10_000 });
});

test('用户表单渲染图片上传、日期与地区控件', async ({ page }) => {
  // 现有实体中 User 字段类型最全（图片/富文本/日期/地区）
  const { dialog, form } = await openAdd(page, '/Admin/User');

  // 图片：上传控件 + 预览（头像 Avatar）
  await expect(form.locator('.file-uploader').first()).toBeAttached();

  // 日期：日期选择器（生日 Birthday）
  await expect(formItem(form, '生日').locator('.el-date-editor').first()).toBeAttached();

  // 地区：四级联动（地区 AreaId）
  await expect(formItem(form, '地区').locator('.el-cascader').first()).toBeAttached();

  await dialog.locator('.el-dialog__footer .el-button').first().click();
  await expect(dialog).toBeHidden({ timeout: 10_000 });
});
