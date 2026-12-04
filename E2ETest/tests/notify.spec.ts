import { expect, test, type APIRequestContext } from '@playwright/test';
import { fieldValue } from './helpers';

let ctx: APIRequestContext;
const notificationIds: Array<string | number> = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const id of notificationIds) {
    await ctx.post('/Notify/Delete', { data: { id } }).catch(() => undefined);
  }
  await ctx.dispose();
});

async function unreadCount() {
  const res = await ctx.get('/Notify/Count');
  expect(res.ok()).toBeTruthy();
  return (await res.json()).data.count as number;
}

async function sendNotification(title: string) {
  const res = await ctx.post('/api/Admin/NotificationSend/Send', {
    data: {
      title,
      content: 'E2E 通知正文',
      category: 'System',
      level: 'Info',
      channels: ['InApp'],
      toAdmins: true,
    },
  });
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);

  const list = await ctx.get('/Notify/List', { params: { pageIndex: 1, pageSize: 50, key: title } });
  const listJson = await list.json();
  const hit = (listJson.data?.items ?? []).find((item: Record<string, unknown>) => fieldValue(item, 'Title') === title);
  expect(hit, '发送后应出现在站内信列表').toBeTruthy();
  notificationIds.push(fieldValue(hit!, 'Id') as string);
}

test.describe('通知铃铛与消息中心', () => {
  test('铃铛显示未读数与最近消息，消息中心可标记已读', async ({ page }) => {
    const title = `e2e6-notify-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sendNotification(title);
    const before = await unreadCount();

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const badge = page.locator('.el-badge__content').first();
    await expect(badge).toHaveText(String(before));

    await page.locator('.notification-bell').click();
    await expect(page.locator('.notice-panel')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.notice-panel')).toContainText(title);

    await page.locator('.notice-panel').getByRole('button', { name: '查看全部' }).click();
    await expect(page).toHaveURL(/\/notify$/);
    await expect(page.locator('.notify-page')).toBeVisible({ timeout: 20_000 });

    const item = page.locator('.notify-item').filter({ hasText: title }).first();
    await expect(item).toBeVisible({ timeout: 20_000 });
    await expect(item).toHaveClass(/notify-item--unread/);
    await item.click();
    await expect(page.locator('.notify-detail-title')).toHaveText(title);

    // 打开详情即标记已读（Soybean 的阅读习惯），未读数随之减少
    await expect(item).not.toHaveClass(/notify-item--unread/);
    await expect.poll(unreadCount).toBe(before - 1);

    // 已读筛选仍能看到该消息
    await page.locator('.notify-filters .el-select').click();
    await page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item')
      .filter({ hasText: /^已读$/ })
      .click();
    await page.locator('.notify-filters').getByPlaceholder('关键字').fill(title);
    await page.locator('.notify-filters').getByRole('button', { name: '查询' }).click();
    await expect(page.locator('.notify-item').filter({ hasText: title })).toBeVisible();
  });
});
