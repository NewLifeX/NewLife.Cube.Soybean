import { expect, test } from '@playwright/test';

async function openAdd(page: import('@playwright/test').Page, pagePath: string) {
  await page.goto(pagePath);
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('.el-dialog:visible');
  const form = dialog.locator('.entity-form');
  await expect(form).toBeVisible({ timeout: 20_000 });
  return { dialog, form };
}

const extensionTab = /^扩展信息$/;

test.describe('表单控件', () => {
  test('新增表单默认选中可编辑页签（FIX-001）', async ({ page }) => {
    const { dialog } = await openAdd(page, '/Admin/Parameter');

    const activeTab = dialog.locator('.el-tabs__item.is-active').first();
    await expect(activeTab).toContainText('基础信息');

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
  });

  test('高级控件按 ItemType 渲染（图片/富文本/Markdown/密码）', async ({ page }) => {
    // 现有后端实体没有 json/color/file 类型的字段元数据，用真实存在的等价高级控件覆盖：
    // image=User.Avatar、html=User.Remark、markdown=Role.Remark、password=SmsConfig.AppSecret
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));

    // 图片上传
    let opened = await openAdd(page, '/Admin/User');
    await expect(opened.form.locator('.file-uploader')).not.toHaveCount(0);
    // HTML 富文本（contenteditable）
    await opened.form.locator('.el-tabs__item').filter({ hasText: extensionTab }).first().click();
    await expect(opened.form.locator('.rich-editor__body').first()).toBeAttached();
    await opened.dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(opened.dialog).toBeHidden({ timeout: 10_000 });

    // Markdown 文本域
    opened = await openAdd(page, '/Admin/Role');
    await opened.form.locator('.el-tabs__item').filter({ hasText: extensionTab }).first().click();
    await expect(opened.form.locator('.markdown-editor textarea').first()).toBeAttached();
    await opened.dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(opened.dialog).toBeHidden({ timeout: 10_000 });

    // 密码输入框（type=password + 显示切换）
    opened = await openAdd(page, '/Admin/SmsConfig');
    await expect(opened.form.locator('input[type="password"]').first()).toBeAttached();
    await opened.dialog.locator('.el-dialog__footer .el-button').first().click();
    await expect(opened.dialog).toBeHidden({ timeout: 10_000 });

    expect(errors).toEqual([]);
  });

  test('表单页路由 Add 打开新增弹窗', async ({ page }) => {
    await page.goto('/Admin/Parameter/Add');
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 30_000 });

    await dialog.locator('.el-dialog__footer .el-button').first().click();
    // 独立表单页在元数据加载后可能被判定为“有未保存修改”，确认后返回列表
    const confirm = page.locator('.el-message-box');
    await confirm.waitFor({ state: 'visible', timeout: 2_000 }).catch(() => undefined);
    if (await confirm.isVisible().catch(() => false)) await confirm.locator('.el-button--primary').click();
    await expect(page).toHaveURL(/\/Admin\/Parameter(\?|$)/, { timeout: 20_000 });
  });
});
