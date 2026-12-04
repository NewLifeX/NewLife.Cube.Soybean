import { expect, test, type APIRequestContext } from '@playwright/test';
import { fieldValue } from './helpers';

let ctx: APIRequestContext;
let roleId: number | undefined;
let userName: string | undefined;
const userPassword = 'e2e6pass123';

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  const suffix = `e2e6_role_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const roleRes = await ctx.post('/api/Admin/Role', {
    data: {
      Name: suffix,
      Type: 2,
      Enable: true,
      DataScope: 0,
      Sort: 1,
      Ex1: 0,
      Ex2: 0,
      Ex3: 0,
      Permission: '16#1,40#1',
    },
  });
  const roleJson = await roleRes.json();
  expect(roleJson.code, JSON.stringify(roleJson)).toBe(0);
  roleId = fieldValue(roleJson.data, 'Id') as number;

  // 登录页用户名校验：4-16 位字母数字下划线
  userName = `e2e6u${String(Date.now()).slice(-8)}${Math.random().toString(36).slice(2, 5)}`;
  const userRes = await ctx.post('/api/Admin/User', {
    data: {
      Name: userName,
      DisplayName: userName,
      Password: userPassword,
      Sex: 1,
      Enable: true,
      RoleIds: String(roleId),
    },
  });
  const userJson = await userRes.json();
  expect(userJson.code, JSON.stringify(userJson)).toBe(0);
});

test.afterAll(async () => {
  if (userName) {
    const res = await ctx.get('/api/Admin/User', { params: { pageIndex: 1, pageSize: 100, q: userName } });
    const json = await res.json();
    for (const row of json.data ?? []) await ctx.delete(`/api/Admin/User/${fieldValue(row, 'Id')}`).catch(() => undefined);
  }
  if (roleId) await ctx.delete(`/api/Admin/Role/${roleId}`).catch(() => undefined);
  await ctx.dispose();
});

test.describe('角色差异与权限拦截', () => {
  test('管理员可见系统管理与魔方管理及完整按钮', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('系统管理').first()).toBeVisible();
    await expect(page.getByText('魔方管理').first()).toBeVisible();
    await expect(page.getByRole('button', { name: '新增' })).toBeVisible();
    await expect(page.getByRole('button', { name: '删除全部' })).toBeVisible();
  });

  test('受限账号只看到授权菜单/按钮，直接访问未授权页被拦截', async ({ browser, baseURL }) => {
    expect(userName).toBeTruthy();
    const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });
    await form.locator('input').first().fill(userName!);
    await form.locator('input[type="password"]').fill(userPassword);
    await form.locator('button.el-button--primary').first().click();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await expect(page.getByText('系统管理').first()).toBeVisible();
    await expect(page.getByText('魔方管理')).toHaveCount(0);
    const menu = page.locator('.el-menu').first();
    await menu.getByText('系统管理', { exact: true }).click();
    await expect(menu.getByText('用户', { exact: true })).toBeVisible();
    await expect(menu.getByText('角色', { exact: true })).toHaveCount(0);

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    // Soybean 对无权限的工具栏按钮保留占位但置灰，编辑/删除等行操作直接隐藏
    await expect(page.getByRole('button', { name: '新增' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '批量删除' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '删除全部' })).toHaveCount(0);
    await expect(page.locator('.el-table__body tr').first().getByRole('button', { name: '编辑' })).toHaveCount(0);
    await expect(page.locator('.el-table__body tr').first().getByRole('button', { name: '查看' })).toBeVisible();

    // 高级下拉保留导出（查看权限），但隐藏导入（需要新增权限）
    await page.getByRole('button', { name: '高级' }).click();
    const dropdown = page.locator('.el-dropdown-menu:visible');
    await expect(dropdown.getByText('导出 CSV', { exact: true })).toBeVisible();
    await expect(dropdown.getByText('导入', { exact: true })).toHaveClass(/is-disabled/);

    // 未授权页面不可进入
    await page.goto('/Admin/Role');
    await expect(page.locator('.entity-list')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '返回首页' })).toBeVisible({ timeout: 20_000 });

    const login = await loginToken(context.request, baseURL!, userName!, userPassword);
    const res = await context.request.get('/api/Admin/Role', {
      headers: { Authorization: `Bearer ${login}` },
      params: { pageIndex: 1, pageSize: 5 },
    });
    expect(res.status()).toBe(403);

    await context.close();
  });
});

async function loginToken(
  request: import('@playwright/test').APIRequestContext,
  baseURL: string,
  username: string,
  password: string,
) {
  const res = await request.post(`${baseURL}/Auth/Login`, { data: { username, password } });
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  const token = json.data?.access_token ?? json.data?.accessToken;
  expect(token).toBeTruthy();
  return token as string;
}
