import { expect, test, type Locator, type Page } from '@playwright/test';

function formItem(scope: Locator, label: string) {
  return scope.locator('.el-form-item').filter({ hasText: new RegExp(`^${label}`) }).first();
}

async function openAdd(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('.el-dialog:visible');
  const form = dialog.locator('.entity-form');
  await expect(form).toBeVisible({ timeout: 20_000 });
  return { dialog, form };
}

async function openTab(form: Locator, label: string) {
  const tab = form.locator('.el-tabs__item').filter({ hasText: new RegExp(`^${label}$`) }).first();
  if (await tab.count()) await tab.click();
}

/** 关闭表单弹窗；改动过字段时确认丢弃 */
async function closeDialog(page: Page, dialog: Locator) {
  await dialog.locator('.el-dialog__footer .el-button').first().click();
  const confirm = page.locator('.el-message-box');
  if (await confirm.isVisible().catch(() => false)) await confirm.locator('.el-button--primary').click();
  await expect(dialog).toBeHidden({ timeout: 10_000 });
}

test.describe('表单 ItemType 与校验', () => {
  test('用户表单渲染文本/密码/图片/日期/下拉/多选/地区/布尔/HTML', async ({ page }) => {
    const { dialog, form } = await openAdd(page, '/Admin/User');

    await openTab(form, '基础信息');
    await expect(formItem(form, '名称').locator('input').first()).toBeVisible();
    await expect(form.locator('input[type="password"]').first()).toBeAttached();
    await expect(formItem(form, '头像').locator('.file-uploader').first()).toBeAttached();
    await expect(formItem(form, '生日').locator('.el-date-editor').first()).toBeAttached();
    await expect(formItem(form, '性别').locator('.el-select').first()).toBeAttached();
    await expect(formItem(form, '年龄').locator('.el-input-number').first()).toBeAttached();
    await expect(formItem(form, '地区').locator('.el-cascader').first()).toBeAttached();

    await openTab(form, '登录信息');
    await expect(formItem(form, '角色组').locator('.el-select').first()).toBeAttached();
    await expect(formItem(form, '启用').locator('.el-switch').first()).toBeAttached();

    await openTab(form, '扩展信息');
    await expect(form.locator('.rich-editor__body').first()).toBeAttached();

    await closeDialog(page, dialog);
  });

  test('参数表单渲染大文本与必填下拉，并阻止空提交', async ({ page }) => {
    const { dialog, form } = await openAdd(page, '/Admin/Parameter');

    await openTab(form, '基础信息');
    await expect(formItem(form, '名称').locator('input').first()).toBeVisible();
    await expect(formItem(form, '长数值').locator('textarea').first()).toBeAttached();
    await expect(formItem(form, '种类').locator('.el-select').first()).toBeAttached();

    await dialog.locator('.el-dialog__footer .el-button--primary').click();
    await expect(dialog.locator('.el-form-item__error').filter({ hasText: '名称' })).toBeVisible();
    await expect(dialog.locator('.el-form-item__error').filter({ hasText: '种类' })).toBeVisible();
    await expect(dialog).toBeVisible();

    await closeDialog(page, dialog);
  });

  test('限流时间按时长控件渲染时分秒', async ({ page }) => {
    const { dialog, form } = await openAdd(page, '/Admin/AccessRule');
    await expect(formItem(form, '限流时间').locator('.time-span').first()).toBeAttached();
    await expect(formItem(form, '限流时间').locator('input')).toHaveCount(3);
    await closeDialog(page, dialog);
  });

  test('后端 fieldErrors 回填到对应字段', async ({ page }) => {
    await page.route('**/api/Admin/User', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 400,
          message: '添加失败！名称已存在',
          data: null,
          fieldErrors: [{ field: 'Name', message: '名称已存在' }]
        })
      });
    });

    const { dialog, form } = await openAdd(page, '/Admin/User');
    await formItem(form, '名称').locator('input').first().fill('field-error-user');
    await formItem(form, '性别').locator('.el-select').first().click();
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: /^男$/ }).first().click();

    await dialog.locator('.el-dialog__footer .el-button--primary').click();
    await expect(dialog.locator('.el-form-item__error').filter({ hasText: '名称已存在' })).toBeVisible({ timeout: 10_000 });

    await page.unroute('**/api/Admin/User');
    await closeDialog(page, dialog);
  });
});
