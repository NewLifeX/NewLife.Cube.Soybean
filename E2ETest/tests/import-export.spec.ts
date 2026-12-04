import { expect, test } from '@playwright/test';
import { buildZip } from './zip';

/**
 * 《皮肤功能清单》§6 要求：Zip 导出下载 + Zip（内含 Csv）导入落库。
 * 列表能力使用内置 Admin/User 验证，与 list-features.spec.ts 保持一致。
 */
const LIST_PATH = '/Admin/User';

test.describe('导入导出（Zip）', () => {
  test('导出 Zip 触发 zip 下载且导出地址为同源单斜杠', async ({ page }) => {
    await page.goto(LIST_PATH);
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    // 导出收纳在「高级」下拉内，格式来自共享常量 EXPORT_FORMATS
    await page.getByRole('button', { name: '高级' }).click();
    const reqPromise = page.waitForRequest(r => r.url().includes('/export'), { timeout: 30_000 });
    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
    await page.getByText('导出 Zip', { exact: true }).click();
    const [req, download] = await Promise.all([reqPromise, downloadPromise]);

    expect(download.suggestedFilename().toLowerCase()).toContain('.zip');
    expect(req.url()).toContain('format=Zip');
    // 协议相对地址（//Admin/User/...）会被浏览器解析成主机名 admin，导出地址必须是同源单斜杠
    const url = new URL(req.url());
    expect(url.host).toBe(new URL(page.url()).host);
    expect(url.pathname.startsWith('//')).toBeFalsy();
  });

  test('导入 Zip（内含 Csv）新增用户并落库', async ({ page }) => {
    await page.goto(LIST_PATH);
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    const name = `e2e-zip-${Date.now()}`;
    // 显式主键：导入走实体 Merge（按主键/唯一索引匹配），给定不冲突的高位主键确保只新增
    const id = 9_400_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password\n${id},${name},Zip导入,admin123\n`;
    const zip = buildZip([{ name: 'users.csv', content: csv }]);

    // 列表工具栏有导入与自定义上传两个隐藏 file input，按 accept 精确定位导入框
    const importResponsePromise = page.waitForResponse(
      r => r.url().includes('/import') && r.request().method() === 'POST',
      { timeout: 30_000 }
    );
    await page.locator('input[type="file"][accept*=".zip"]').setInputFiles({
      name: 'users.zip',
      mimeType: 'application/zip',
      buffer: zip
    });
    const importResponse = await importResponsePromise;
    expect(importResponse.ok()).toBeTruthy();
    const importBody = await importResponse.json();
    expect(importBody.code).toBe(0);
    expect(importBody.data?.success).toBeGreaterThanOrEqual(1);

    // C-07：Zip 自动解包导入，结果弹窗给出汇总
    const dialog = page.locator('.el-dialog:visible').filter({ hasText: '导入结果' });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText('成功').first()).toBeVisible();
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();

    // 落库校验：按用户名搜索能查到导入行
    const res = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(name)}`);
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(JSON.stringify(body)).toContain('Zip导入');

    // 清理导入行，避免污染后续会话
    for (const row of (body.data ?? []) as Array<Record<string, unknown>>) {
      const rowName = row.name ?? row.Name;
      const rowId = row.id ?? row.Id;
      if (rowName === name && rowId != null) await page.request.delete(`/api/Admin/User/${rowId}`);
    }
  });
});
