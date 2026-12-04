import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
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

async function createUser(name: string, extra: Record<string, unknown> = {}) {
  const res = await ctx.post('/api/Admin/User', {
    data: { Name: name, DisplayName: name, Password: 'e2e12345', Sex: 1, Enable: true, ...extra },
  });
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  created.push({ path: '/api/Admin/User', id: fieldValue(json.data, 'Id') });
}

async function createParameter(name: string, extra: Record<string, unknown> = {}) {
  const res = await ctx.post('/api/Admin/Parameter', {
    data: { Name: name, Kind: 0, Enable: true, Ex1: 0, Ex2: 0, Ex3: 0, ...extra },
  });
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  created.push({ path: '/api/Admin/Parameter', id: fieldValue(json.data, 'Id') });
}

async function cellByHeader(page: Page, row: Locator, header: string) {
  const headers = page.locator('.el-table__header th');
  const count = await headers.count();
  for (let i = 0; i < count; i++) {
    if ((await headers.nth(i).innerText()).includes(header)) return row.locator('td').nth(i);
  }
  throw new Error(`未找到列：${header}`);
}

test.describe('列表 ItemType 渲染', () => {
  test('文本/布尔/枚举/关联/图片按元数据渲染', async ({ page }) => {
    const name = unique('types');
    await createUser(name, { Sex: 1, Enable: true, RoleIds: '3' });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await searchKeyword(page, name);
    const row = page.locator('.el-table__body tr', { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });

    await expect(row).toContainText(name);
    await expect((await cellByHeader(page, row, '性别')).getByText('男', { exact: true })).toBeVisible();
    await expect((await cellByHeader(page, row, '角色')).getByText('普通用户', { exact: true })).toBeVisible();
    await expect((await cellByHeader(page, row, '启用')).locator('.el-switch')).toHaveClass(/is-checked/);
    const avatar = (await cellByHeader(page, row, '头像')).locator('img.entity-list__image');
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', /\/Cube\/Avatar\?id=/);
  });

  test('整数列右对齐并显示千分位', async ({ page }) => {
    const name = unique('num');
    await createUser(name, { Logins: 1234 });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await searchKeyword(page, name);
    const row = page.locator('.el-table__body tr', { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });

    const cell = await cellByHeader(page, row, '登录次数');
    await expect(cell).toHaveText('1,234');
    await expect(cell).toHaveClass(/is-right/);
  });

  test('日期时间列按完整时间展示', async ({ page }) => {
    const name = unique('dt');
    await createParameter(name);

    await page.goto('/Admin/Parameter');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await searchKeyword(page, name);
    const row = page.locator('.el-table__body tr', { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });

    const cell = await cellByHeader(page, row, '更新时间');
    await expect(cell).toHaveText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
  });

  test('HTML 列按纯文本渲染且超链接列可点击', async ({ page }) => {
    const name = unique('html');
    await createParameter(name, { Remark: '<b>加粗内容</b><i>斜体内容</i>' });

    // 审计日志异步落库，先等接口能查到再打开页面
    await expect
      .poll(
        async () => {
          const res = await ctx.get('/api/Admin/Log', { params: { pageIndex: 1, pageSize: 20, q: name } });
          const json = await res.json();
          return (json.data ?? []).length;
        },
        { timeout: 20_000 }
      )
      .toBeGreaterThan(0);

    await page.goto('/Admin/Log');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await searchKeyword(page, name);
    const row = page.locator('.el-table__body tr', { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });

    const remark = await cellByHeader(page, row, '详细信息');
    await expect(remark).toContainText('加粗内容');
    await expect(remark).toContainText('斜体内容');
    await expect(remark).not.toContainText('<b>');
    await expect(remark).not.toContainText('<i>');

    const trace = (await cellByHeader(page, row, '性能追踪')).locator('a');
    await expect(trace).toBeVisible();
    await expect(trace).toHaveAttribute('href', /star\.newlifex\.com\/trace\?id=/);
  });

  test('只读日志页不提供新增与删除入口', async ({ page }) => {
    await page.goto('/Admin/Log');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: '新增' })).toHaveCount(0);
    await expect(page.locator('.el-table__body tr').first().getByRole('button', { name: '删除' })).toHaveCount(0);
  });
});
