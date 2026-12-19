import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { fieldValue, getEntityRows, entityPath, deleteRows } from './helpers';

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

/** 查询参数名由 /meta 下发（PascalCase），按大小写不敏感匹配 */
function urlHas(url: string, text: string) {
  return decodeURIComponent(url).toLowerCase().includes(text.toLowerCase());
}

async function createUser(name: string, extra: Record<string, unknown> = {}) {
  const res = await ctx.post('/api/Admin/User', {
    data: { Name: name, DisplayName: name, Password: 'e2e12345', Sex: 1, Enable: true, ...extra },
  });
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  created.push({ path: '/api/Admin/User', id: fieldValue(json.data, 'Id') ?? fieldValue(json.data, 'id') });
  return json.data;
}

async function createRole(name: string) {
  const res = await ctx.post('/api/Admin/Role', {
    data: { Name: name, Type: 2, Enable: true, DataScope: 0, Sort: 1, Ex1: 0, Ex2: 0, Ex3: 0 },
  });
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  created.push({ path: '/api/Admin/Role', id: fieldValue(json.data, 'Id') ?? fieldValue(json.data, 'id') });
}

/** 搜索区表单项：按标签锚定，避免“名称/用户名称”误匹配 */
function searchItem(page: Page, label: string): Locator {
  return page
    .locator('.dynamic-search .el-form-item')
    .filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^${label}`) }) })
    .first();
}

async function expandSearch(page: Page) {
  await expect(page.locator('.dynamic-search .el-form-item').first()).toBeVisible({ timeout: 20_000 });
  const expand = page.locator('.dynamic-search').getByRole('button', { name: '展开', exact: true });
  if (await expand.isVisible().catch(() => false)) await expand.click();
}

async function pickSelect(page: Page, label: string, option: string) {
  await searchItem(page, label).locator('.el-select').click();
  const item = page
    .locator('.el-select-dropdown:visible .el-select-dropdown__item')
    .filter({ hasText: new RegExp(`^${option}$`) })
    .first();
  await expect(item).toBeVisible();
  await item.click();
}

async function query(page: Page) {
  await page.locator('.dynamic-search').getByRole('button', { name: '查询', exact: true }).click();
}

test.describe('搜索区控件（真实 /meta）', () => {
  test('布尔/枚举/数据源多选/日期区间/地区控件按元数据渲染', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);

    await expect(searchItem(page, '性别').locator('.el-select')).toBeVisible();
    await expect(searchItem(page, '角色').locator('.el-select')).toBeVisible();
    await expect(searchItem(page, '部门').locator('.el-select')).toBeVisible();
    await expect(searchItem(page, '在线').locator('.el-select')).toBeVisible();
    await expect(searchItem(page, '启用').locator('.el-select')).toBeVisible();
    await expect(searchItem(page, '地区').locator('.el-cascader')).toBeVisible();
    await expect(searchItem(page, '更新时间').locator('.el-date-editor')).toBeVisible();
  });

  test('布尔条件提交 enable=0 且只显示停用行', async ({ page }) => {
    const name = unique('bool');
    await createUser(name, { Enable: false });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);
    await pickSelect(page, '启用', '否');

    const wait = page.waitForResponse(
      res => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'enable=0') && res.request().method() === 'GET'
    );
    await query(page);
    const json = await (await wait).json();
    const hit = (json.data ?? []).find((row: Record<string, unknown>) => fieldValue(row, 'Name') === name);
    expect(hit, '按启用=否过滤后应包含新建的停用用户').toBeTruthy();
    expect(fieldValue(hit!, 'Enable')).toBe(false);
    expect((json.data ?? []).every((row: Record<string, unknown>) => fieldValue(row, 'Enable') === false)).toBe(true);
  });

  test('枚举单选提交 sex=1 且只返回男性', async ({ page }) => {
    const prefix = unique('sex');
    await createUser(`${prefix}-male`, { Sex: 1 });
    await createUser(`${prefix}-female`, { Sex: 2 });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);
    await pickSelect(page, '性别', '男');

    const wait = page.waitForResponse(
      res => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'sex=1')
    );
    await query(page);
    const json = await (await wait).json();
    const names = (json.data ?? []).map((row: Record<string, unknown>) => String(fieldValue(row, 'Name')));
    expect(names).toContain(`${prefix}-male`);
    expect(names).not.toContain(`${prefix}-female`);
    expect((json.data ?? []).every((row: Record<string, unknown>) => Number(fieldValue(row, 'Sex')) === 1)).toBe(true);
  });

  test('数据源多选提交逗号串并过滤角色', async ({ page }) => {
    const name = unique('roles');
    await createUser(name, { RoleIds: '1,4' });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);

    await searchItem(page, '角色').locator('.el-select').click();
    const dropdown = page.locator('.el-select-dropdown:visible');
    await dropdown.locator('.el-select-dropdown__item').filter({ hasText: /^管理员$/ }).first().click();
    await dropdown.locator('.el-select-dropdown__item').filter({ hasText: /^游客$/ }).first().click();
    await page.keyboard.press('Escape');

    const wait = page.waitForResponse(
      res => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'roleId=1,4')
    );
    await query(page);
    const json = await (await wait).json();
    const names = (json.data ?? []).map((row: Record<string, unknown>) => String(fieldValue(row, 'Name')));
    expect(names).toContain(name);
  });

  test('用户选择器按姓名搜索提交 userId，重置后请求不再携带该条件', async ({ page }) => {
    const name = unique('kw');
    const created = await createUser(name);
    const id = fieldValue(created, 'Id');

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);

    await searchItem(page, '用户').locator('.el-select').click();
    await searchItem(page, '用户').locator('.el-select input').first().fill(name);
    const option = page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item')
      .filter({ hasText: name })
      .first();
    await expect(option).toBeVisible({ timeout: 20_000 });
    await option.click();
    await page.keyboard.press('Escape');

    const wait = page.waitForResponse(
      res => res.url().includes('/api/Admin/User') && urlHas(res.url(), `userId=${id}`)
    );
    await query(page);
    const json = await (await wait).json();
    expect(
      (json.data ?? []).some((row: Record<string, unknown>) => fieldValue(row, 'Name') === name),
      '应按用户编号找到新建用户'
    ).toBe(true);

    await expect(page.locator('.el-table__body tr', { hasText: name }).first()).toBeVisible();

    const resetWait = page.waitForResponse(
      res => res.url().includes('/api/Admin/User') && !urlHas(res.url(), `userId=${id}`) && res.request().method() === 'GET'
    );
    await page.locator('.dynamic-search').getByRole('button', { name: '重置', exact: true }).click();
    await resetWait;
    await expect.poll(async () => page.locator('.el-table__body tr').count()).toBeGreaterThan(1);
  });

  test('日期区间提交 dtStart/dtEnd 并包含新建记录', async ({ page }) => {
    const name = unique('date');
    await createRole(name);
    const today = new Date();
    const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')} 00:00:00`;
    const tomorrow = new Date(today.getTime() + 86_400_000);
    const end = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')} 00:00:00`;

    await page.goto('/Admin/Role');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);
    const range = searchItem(page, '更新时间').locator('.el-date-editor input');
    await range.nth(0).click();
    await range.nth(0).fill(start);
    await page.keyboard.press('Enter');
    await range.nth(1).fill(end);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');

    const wait = page.waitForResponse(
      res => res.url().includes('/api/Admin/Role') && res.url().includes('dtStart=') && res.url().includes('dtEnd=')
    );
    await query(page);
    const json = await (await wait).json();
    expect((json.data ?? []).some((row: Record<string, unknown>) => fieldValue(row, 'Name') === name)).toBe(true);
  });

  test('地区级联选择省市区后提交 areaId 并过滤', async ({ page }) => {
    const name = unique('area');
    await createUser(name, { AreaId: 110101 });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);

    await searchItem(page, '地区').locator('.el-cascader').click();
    const panel = page.locator('.el-cascader__dropdown:visible');
    await panel.locator('.el-cascader-node').filter({ hasText: /^北京$/ }).first().click();
    await panel.locator('.el-cascader-node').filter({ hasText: /^市辖区$/ }).first().click();
    await panel.locator('.el-cascader-node').filter({ hasText: /^东城$/ }).first().click();

    const wait = page.waitForResponse(res => urlHas(res.url(), 'areaId=110101'));
    await query(page);
    const json = await (await wait).json();
    const names = (json.data ?? []).map((row: Record<string, unknown>) => String(fieldValue(row, 'Name')));
    expect(names).toContain(name);
    expect((json.data ?? []).every((row: Record<string, unknown>) => Number(fieldValue(row, 'AreaId')) === 110101)).toBe(
      true
    );
  });

  test('在线条件提交 online=1 且结果少于全量', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await expandSearch(page);
    await pickSelect(page, '在线', '是');

    const wait = page.waitForResponse(res => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'online=1'));
    await query(page);
    const json = await (await wait).json();
    const all = await getEntityRows(page);
    expect((json.data ?? []).length).toBeLessThan(all.length);
  });
});
