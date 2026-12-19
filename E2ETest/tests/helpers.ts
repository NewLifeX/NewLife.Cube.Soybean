import { expect, type Page } from '@playwright/test';

/** 字典参数实体：必填项少（名称/种类），后端真实存在，适合走完整 CRUD */
export const entityPath = '/api/Admin/Parameter';

/** 用例数据的主显示字段 */
export const nameField = 'Name';

/** 后端 JSON 大小写随序列化配置变化：先精确匹配，找不到再按不区分大小写取值 */
export function fieldValue(row: Record<string, unknown>, name: string) {
  if (!row || !name) return undefined;
  if (Object.prototype.hasOwnProperty.call(row, name)) return row[name];

  const lower = name.toLowerCase();
  const key = Object.keys(row).find(item => item.toLowerCase() === lower);

  return key ? row[key] : undefined;
}

export async function getEntityRows(page: Page, keyword?: string) {
  const query = new URLSearchParams({ pageIndex: '1', pageSize: '50' });
  if (keyword) query.set('q', keyword);

  const url = `${entityPath}?${query}`;
  const response = await page.request.get(url);
  expect(response.ok(), `GET ${url} -> HTTP ${response.status()}`).toBeTruthy();

  const body = await response.json();
  expect(fieldValue(body, 'code'), `GET ${url} 业务码`).toBe(0);

  const data = fieldValue(body, 'data');

  return (Array.isArray(data) ? data : []) as Record<string, unknown>[];
}

/** 按主显示字段精确轮询：实体缓存可能滞后，不能用「查到任意一行」判定成功 */
export async function waitForRow(page: Page, name: string) {
  for (let i = 0; i < 40; i++) {
    const rows = await getEntityRows(page, name);
    const hit = rows.find(row => String(fieldValue(row, nameField) ?? '') === name);
    if (hit) return hit;
    await page.waitForTimeout(250);
  }

  return undefined;
}

/** 测试数据自建自清：按前缀删除本次用例创建的记录 */
export async function deleteRows(page: Page, name: string) {
  const rows = await getEntityRows(page, name);
  for (const row of rows) {
    const id = fieldValue(row, 'Id');
    if (id !== undefined && id !== null && id !== '') await page.request.delete(`${entityPath}/${id}`);
  }
}

/**
 * 列表页的关键字搜索框。
 *
 * 新 /meta 不再下发 Q 关键字项后，多数实体没有这个控件；只应在确实存在 keyword
 * 搜索项的实体上使用（存在 `.dynamic-search__keyword`）。
 */
export function keywordInput(page: Page) {
  return page.locator('.dynamic-search__keyword input, .dynamic-search__keyword').first();
}

/**
 * 按名称定位记录的兼容辅助：新元数据没有关键字控件时改走 URL 的 q 查询。
 *
 * 后端 Search 仍接受 `q`；列表会把 URL 中的标量查询参数作为初始过滤条件，
 * 因此只验证“找得到新建记录”的旧用例可继续使用。搜索区控件本身的行为
 * 由 search-controls.spec.ts 按新的元数据控件覆盖。
 */
export async function searchKeyword(page: Page, keyword: string) {
  const url = new URL(page.url());
  url.searchParams.set('q', keyword);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
}
