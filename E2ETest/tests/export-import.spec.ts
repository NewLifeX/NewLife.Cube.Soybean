import { expect, test, type APIRequestContext } from '@playwright/test';
import { fieldValue } from './helpers';

let ctx: APIRequestContext;
const created: Array<{ path: string; id: unknown }> = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const item of created.reverse()) {
    if (item.id !== undefined && item.id !== null) await ctx.delete(`${item.path}/${item.id}`).catch(() => undefined);
  }
  await ctx.dispose();
});

const formats = [
  { key: 'Excel', label: '导出 Excel', ext: '.xlsx' },
  { key: 'Csv', label: '导出 CSV', ext: '.csv' },
  { key: 'Json', label: '导出 JSON', ext: '.json' },
  { key: 'Xml', label: '导出 XML', ext: '.xml' },
  { key: 'Zip', label: '导出 Zip', ext: '.zip' }
];

test.describe('导出与导入', () => {
  test('五种格式均可下载且导出携带当前查询条件', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.dynamic-search .el-form-item').first()).toBeVisible({ timeout: 20_000 });
    const sex = page
      .locator('.dynamic-search .el-form-item')
      .filter({ has: page.locator('.el-form-item__label', { hasText: /^性别/ }) })
      .first()
      .locator('.el-select');
    await sex.click();
    const male = page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item')
      .filter({ hasText: /^男$/ })
      .first();
    await expect(male).toBeVisible({ timeout: 10_000 });
    await male.click();
    const searchWait = page.waitForResponse(res => res.url().includes('sex=1') && res.url().includes('/api/Admin/User'));
    await page.locator('.dynamic-search').getByRole('button', { name: '查询', exact: true }).click();
    await searchWait;

    for (const format of formats) {
      await page.getByRole('button', { name: '高级' }).click();
      const requestWait = page.waitForRequest(
        req => req.url().includes(`format=${format.key}`) && decodeURIComponent(req.url()).includes('sex=1')
      );
      const downloadWait = page.waitForEvent('download');
      await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').filter({ hasText: format.label }).click();
      const [request, download] = await Promise.all([requestWait, downloadWait]);

      expect(decodeURIComponent(request.url())).toContain('sex=1');
      expect(download.suggestedFilename().toLowerCase().endsWith(format.ext)).toBe(true);
      expect(await download.failure()).toBeNull();
    }
  });

  test('导入 CSV 真实落库并可按关键字查询', async ({ page }) => {
    const name = `e2e6-csv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const id = 8_700_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password,Sex,Enable\n${id},${name},CSV导入,admin123,1,true\n`;

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    const importWait = page.waitForResponse(
      res => res.url().includes('/import') && res.request().method() === 'POST'
    );
    await page.locator('input[type="file"][accept*=".csv"]').setInputFiles({
      name: `${name}.csv`,
      mimeType: 'text/csv',
      buffer: Buffer.from(`\ufeff${csv}`, 'utf8')
    });
    const response = await importWait;
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.code).toBe(0);
    expect(body.data?.success).toBeGreaterThanOrEqual(1);

    const dialog = page.locator('.el-dialog:visible').filter({ hasText: '导入结果' });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText('成功').first()).toBeVisible();
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();

    const list = await ctx.get('/api/Admin/User', { params: { pageIndex: 1, pageSize: 50, q: name } });
    const json = await list.json();
    const hit = (json.data ?? []).find((row: Record<string, unknown>) => fieldValue(row, 'Name') === name);
    expect(hit, '导入后应能通过接口查到新用户').toBeTruthy();
    created.push({ path: '/api/Admin/User', id: fieldValue(hit!, 'Id') });
  });

  test('导入非法文件给出明确错误', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await page.locator('input[type="file"][accept*=".csv"]').setInputFiles({
      name: 'not-a-table.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('this is not a table')
    });

    const message = page.locator('.el-message--warning').filter({ hasText: '不支持的文件类型' });
    await expect(message).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.el-dialog:visible').filter({ hasText: '导入结果' })).toHaveCount(0);
  });
});
