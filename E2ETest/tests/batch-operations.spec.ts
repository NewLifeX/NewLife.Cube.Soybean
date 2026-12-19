import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { fieldValue, searchKeyword } from './helpers';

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

function unique(label: string) {
  return `e2e6-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

async function createParameter(name: string) {
  const res = await ctx.post('/api/Admin/Parameter', {
    data: { Name: name, Kind: 0, Enable: true, Ex1: 0, Ex2: 0, Ex3: 0 },
  });
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  created.push({ path: '/api/Admin/Parameter', id: fieldValue(json.data, 'Id') });
}

async function openList(page: Page, keyword: string) {
  await page.goto('/Admin/Parameter');
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
  await searchKeyword(page, keyword);
}

async function selectRows(page: Page, names: string[]) {
  for (const name of names) {
    const row = page.locator('.el-table__body tr', { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.locator('.el-checkbox').first().click();
  }
}

async function parameters(keyword: string) {
  const res = await ctx.get('/api/Admin/Parameter', { params: { pageIndex: 1, pageSize: 100, q: keyword } });
  const json = await res.json();
  return (json.data ?? []) as Array<Record<string, unknown>>;
}

test.describe('批量操作与删除全部', () => {
  test('批量停用与批量启用作用于选中行', async ({ page }) => {
    const prefix = unique('batch');
    await createParameter(`${prefix}-1`);
    await createParameter(`${prefix}-2`);

    await openList(page, prefix);
    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);
    await expect(page.locator('.entity-list__batch-bar')).toContainText('已选 2 项');

    const disableWait = page.waitForResponse(
      res => res.url().includes('/disableSelect') && res.request().method() === 'POST'
    );
    await page.locator('.entity-list__batch-bar').getByRole('button', { name: '批量停用' }).click();
    const disableConfirm = page.locator('.el-message-box');
    await expect(disableConfirm).toBeVisible();
    await disableConfirm.locator('.el-button--primary').click();
    await disableWait;
    await expect.poll(async () => (await parameters(prefix)).every(row => fieldValue(row, 'Enable') === false)).toBe(true);

    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);
    const enableWait = page.waitForResponse(
      res => res.url().includes('/enableSelect') && res.request().method() === 'POST'
    );
    await page.locator('.entity-list__batch-bar').getByRole('button', { name: '批量启用' }).click();
    const enableConfirm = page.locator('.el-message-box');
    await expect(enableConfirm).toBeVisible();
    await enableConfirm.locator('.el-button--primary').click();
    await enableWait;
    await expect.poll(async () => (await parameters(prefix)).every(row => fieldValue(row, 'Enable') === true)).toBe(true);
  });

  test('批量删除选中行', async ({ page }) => {
    const prefix = unique('batchdel');
    await createParameter(`${prefix}-1`);
    await createParameter(`${prefix}-2`);

    await openList(page, prefix);
    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);

    const deleteWait = page.waitForResponse(
      res => res.url().includes('/api/Admin/Parameter') && res.request().method() === 'DELETE' && res.url().includes('ids=')
    );
    await page.locator('.entity-list__batch-bar').getByRole('button', { name: /批量删除/ }).click();
    const confirm = page.locator('.el-message-box');
    await expect(confirm).toBeVisible();
    await confirm.locator('.el-button--primary').click();
    await deleteWait;

    await expect.poll(async () => (await parameters(prefix)).length).toBe(0);
  });

  test('删除全部按当前查询条件删除并展示二次确认', async ({ page }) => {
    const prefix = unique('delall');
    await createParameter(`${prefix}-1`);
    await createParameter(`${prefix}-2`);

    await page.goto('/Admin/Parameter');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: '删除全部' })).toBeDisabled();

    await searchKeyword(page, prefix);
    await expect(page.getByRole('button', { name: '删除全部' })).toBeEnabled();

    const deleteWait = page.waitForResponse(
      res => res.url().includes('/api/Admin/Parameter') && res.request().method() === 'DELETE' && res.url().includes(`q=${prefix}`)
    );
    await page.getByRole('button', { name: '删除全部' }).click();
    const confirm = page.locator('.el-message-box');
    await expect(confirm).toContainText('确认按当前查询条件删除全部匹配数据吗');
    await confirm.locator('.el-button--primary').click();
    await deleteWait;

    await expect.poll(async () => (await parameters(prefix)).length).toBe(0);
  });
});
