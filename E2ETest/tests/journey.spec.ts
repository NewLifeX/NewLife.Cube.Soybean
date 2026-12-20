/**
 * 全链路旅程（《皮肤功能清单》§6.4 手工冒烟自动化）
 *
 * 登录 → 工作台 → 主题 → 语言 → 列表 → 搜索 → 新增 → 导出 CSV →
 * 通知 → 个人中心/安全中心 → 退出登录。每一步都校验真实数据或请求。
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fieldValue, searchKeyword } from './helpers';

test.use({ storageState: { cookies: [], origins: [] } });

const USER = '/api/Admin/User';
const prefix = `journey-${Date.now()}`;

function dataRows(page: Page) {
  return page.locator('.el-table__body tr').filter({ hasText: /\S/ });
}

function totalText(page: Page) {
  return page.locator('.el-pagination').getByText(/共 \d+ 条/).first();
}

/** 查询参数名由 /meta 下发，大小写可能随元数据变化；按名称大小写不敏感取值 */
function queryParam(url: string, name: string) {
  try {
    for (const [key, value] of new URL(url).searchParams) {
      if (key.toLowerCase() === name.toLowerCase()) return value;
    }
  } catch {
    // 非法 URL 按无参数处理
  }
  return null;
}

function formItem(scope: Locator, label: string) {
  return scope.locator('.el-form-item').filter({ hasText: new RegExp(`^${label}`) }).first();
}

async function login(page: Page) {
  await page.goto('/login');
  const form = page.locator('form').first();
  await expect(form).toBeVisible({ timeout: 30_000 });
  await form.locator('input').first().fill('admin');
  await form.locator('input[type="password"]').fill('admin');
  await form.locator('button.el-button--primary').first().click();
  await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
}

async function createUser(page: Page, name: string) {
  const res = await page.request.post(USER, {
    data: { Name: name, Password: 'admin123', DisplayName: name, Sex: 1, Enable: true, RoleId: 3 },
  });
  const json = await res.json();
  expect(json.code, JSON.stringify(json)).toBe(0);
  return json.data as Record<string, unknown>;
}

async function findUsers(page: Page, keyword: string) {
  const res = await page.request.get(USER, { params: { pageIndex: 1, pageSize: 50, q: keyword } });
  const json = await res.json();
  return (json.data ?? []) as Array<Record<string, unknown>>;
}

async function cleanup(page: Page, names: string[], notification?: string) {
  for (const name of names) {
    const rows = await findUsers(page, name).catch(() => []);
    for (const row of rows) {
      if (String(fieldValue(row, 'Name') ?? '') !== name) continue;
      const id = fieldValue(row, 'Id');
      if (id != null) await page.request.delete(`${USER}/${id}`).catch(() => undefined);
    }
  }
  if (!notification) return;
  const found = await (await page.request.get('/api/Admin/NotificationRecord', { params: { pageIndex: 1, pageSize: 50, q: notification } })).json().catch(() => null);
  for (const row of found?.data ?? []) await page.request.post('/Notify/Delete', { data: { Id: fieldValue(row, 'Id'), id: fieldValue(row, 'Id') } }).catch(() => undefined);
}

test('《皮肤功能清单》§6.4 手工冒烟全链路', async ({ page }) => {
  const created: string[] = [];
  const notificationTitle = `${prefix}-notify`;
  let notificationSent = false;

  try {
    await test.step('1. 登录 admin/admin 进入工作台，KPI 为真实数值', async () => {
      await login(page);
      const kpi = page.locator('.kpi-card').filter({ hasText: '用户总数' }).first();
      await expect(kpi).toBeVisible();
      const value = (await kpi.locator('.kpi-card__value').innerText()).trim();
      expect(value, `用户总数应为数值，实际「${value}」`).toMatch(/^\d[\d,.]*%?$/);
      expect(Number(value.replace(/[,%]/g, ''))).toBeGreaterThan(0);

      const dash = await (await page.request.get('/api/Admin/Index/Dashboard')).json();
      expect(dash.code, JSON.stringify(dash)).toBe(0);
      expect((dash.data?.kpis ?? []).some((item: Record<string, unknown>) => item.name === 'UserCount' || item.label === '用户总数')).toBe(true);
    });

    await test.step('2. 深色主题切换改写根节点 class，再切回浅色', async () => {
      const html = page.locator('html');
      await expect(html).not.toHaveClass(/dark/);
      // 主题模式按钮紧跟在语言切换之后，按 light → dark → auto → light 循环
      const themeToggle = page.locator('header .lang-switch').locator('xpath=following::button[1]');
      await themeToggle.click();
      await expect(html).toHaveClass(/dark/);

      await themeToggle.click();
      await themeToggle.click();
      await expect(html).not.toHaveClass(/dark/);
    });

    await test.step('3. 英文切换同步 html lang、侧栏与列头，再切回中文', async () => {
      await page.goto('/Admin/User');
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('.el-table__header').getByText('性别', { exact: true })).toBeVisible();

      const switchLanguage = async (label: string) => {
        await page.locator('.lang-switch').click();
        const reload = page.waitForEvent('load', { timeout: 30_000 });
        await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').filter({ hasText: label }).click();
        await reload;
      };

      await switchLanguage('English');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
      // 菜单分组名是管理员可编辑的后端库值，缺词条时会原样返回；这里断言稳定翻译的叶子菜单
      await expect(page.getByRole('menuitem', { name: 'User', exact: true }).first()).toBeVisible();
      await expect(page.getByRole('menuitem', { name: '用户', exact: true })).toHaveCount(0);
      await expect(page.locator('.el-table__header').getByText('Gender', { exact: true })).toBeVisible();

      await switchLanguage('简体中文');
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
      await expect(page.getByText('系统管理').first()).toBeVisible();
      await expect(page.locator('.el-table__header').getByText('性别', { exact: true })).toBeVisible();
    });

    await test.step('4. 用户列表展示数据行与总数', async () => {
      await page.goto('/Admin/User');
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await expect(totalText(page)).toBeVisible();
      await expect(dataRows(page).first()).toBeVisible({ timeout: 30_000 });
      expect(await dataRows(page).count()).toBeGreaterThan(0);
      const before = Number((await totalText(page).innerText()).replace(/\D/g, ''));
      expect(before).toBeGreaterThan(0);
    });

    await test.step('5. 用户选择器提交 userId 查询参数并刷新列表', async () => {
      const first = await createUser(page, `${prefix}-a`);
      const second = await createUser(page, `${prefix}-b`);
      created.push(`${prefix}-a`, `${prefix}-b`);
      const firstId = fieldValue(first, 'Id');
      expect(firstId).toBeTruthy();
      expect(fieldValue(second, 'Id')).toBeTruthy();

      await page.goto('/Admin/User');
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => Number((await totalText(page).innerText()).replace(/\D/g, '')), { timeout: 15_000 }).toBeGreaterThan(2);

      await expect(page.locator('.dynamic-search .el-form-item').first()).toBeVisible({ timeout: 20_000 });
      const expand = page.locator('.dynamic-search').getByRole('button', { name: '展开', exact: true });
      if (await expand.isVisible().catch(() => false)) await expand.click();

      const userItem = page
        .locator('.dynamic-search .el-form-item')
        .filter({ has: page.locator('.el-form-item__label', { hasText: /^用户/ }) })
        .first();
      await userItem.locator('.el-select').click();
      await userItem.locator('.el-select input').first().fill(`${prefix}-a`);
      const option = page
        .locator('.el-select-dropdown:visible .el-select-dropdown__item')
        .filter({ hasText: `${prefix}-a` })
        .first();
      await expect(option).toBeVisible({ timeout: 20_000 });
      await option.click();
      await page.keyboard.press('Escape');

      const responsePromise = page.waitForResponse((res) => {
        if (!res.url().includes('/api/Admin/User')) return false;
        return res.request().method() === 'GET' && queryParam(res.url(), 'userId') === String(firstId);
      });
      await page.locator('.dynamic-search').getByRole('button', { name: '查询', exact: true }).click();
      const response = await responsePromise;
      expect(queryParam(response.url(), 'userId')).toBe(String(firstId));
      expect(response.ok()).toBeTruthy();

      // 后端 UserController.Search 暂不读取用户页的 UserId 参数（已登记 IMP-004），
      // 这里只验证皮肤确实提交了所选编号并刷新了列表；日志/在线用户等页面的筛选另测。
      await expect(dataRows(page).filter({ hasText: `${prefix}-a` })).toHaveCount(1);
      await expect(dataRows(page).filter({ hasText: `${prefix}-b` })).toHaveCount(1);
    });

    await test.step('6. 只填必填新增用户，列表与接口均可查到', async () => {
      const name = `${prefix}-ui`;
      created.push(name);
      await page.getByRole('button', { name: '新增' }).click();
      const dialog = page.locator('.el-dialog:visible');
      const form = dialog.locator('.entity-form');
      await expect(form).toBeVisible({ timeout: 20_000 });
      const basicTab = form.locator('.el-tabs__item').filter({ hasText: /^基础信息$/ }).first();
      if (await basicTab.count()) await basicTab.click();

      await formItem(form, '名称').locator('input').first().fill(name);
      await formItem(form, '密码').locator('input').first().fill('admin123');
      await formItem(form, '性别').locator('.el-select').first().click();
      await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: /^男$/ }).first().click();
      await dialog.locator('.el-dialog__footer .el-button--primary').click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });

      await page.reload();
      await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
      await searchKeyword(page, name);
      await expect(page.locator('.el-table__body tr', { hasText: name }).first()).toBeVisible({ timeout: 30_000 });
      const rows = await findUsers(page, name);
      expect(rows.some((row) => String(fieldValue(row, 'Name') ?? '') === name)).toBe(true);
    });

    await test.step('7. 导出 CSV 产生真实下载且文件名为 .csv', async () => {
      await page.getByRole('button', { name: '高级' }).click();
      const requestPromise = page.waitForRequest((req) => req.url().includes('/export') && req.url().includes('format=Csv'), { timeout: 20_000 });
      const downloadPromise = page.waitForEvent('download', { timeout: 20_000 });
      await page
        .locator('.el-dropdown-menu:visible .el-dropdown-menu__item')
        .filter({ hasText: '导出 CSV' })
        .click();
      const [request, download] = await Promise.all([requestPromise, downloadPromise]);

      expect(download.suggestedFilename()).toMatch(/\.csv$/i);
      expect(await download.failure()).toBeNull();
      const url = new URL(request.url());
      expect(url.pathname).toMatch(/^(?:\/api)?\/Admin\/User\/export$/);
      expect(url.searchParams.get('format')).toBe('Csv');
      expect(url.searchParams.get('q')).toBe(`${prefix}-ui`);
    });

    await test.step('8. 通知铃铛展示未读数并可打开下拉', async () => {
      const send = await page.request.post('/api/Admin/NotificationSend/Send', {
        data: {
          title: notificationTitle,
          content: 'E2E 旅程通知',
          category: 'System',
          level: 'Info',
          channels: ['InApp'],
          toAdmins: true,
        },
      });
      expect((await send.json()).code).toBe(0);
      notificationSent = true;

      let unread = 0;
      await expect
        .poll(async () => {
          const json = await (await page.request.get('/Notify/Count')).json();
          unread = json.data?.count ?? 0;
          return unread;
        }, { timeout: 10_000 })
        .toBeGreaterThan(0);

      await page.goto('/workbench');
      await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.el-badge__content').first()).toHaveText(String(unread));
      await page.locator('.notification-bell').click();
      await expect(page.locator('.notice-panel')).toContainText(notificationTitle);
    });

    await test.step('9. 个人中心与安全中心可打开且关键区块可见', async () => {
      await page.goto('/profile');
      await expect(page.getByText('基本信息', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('第三方绑定').first()).toBeVisible();

      await page.goto('/profile/security');
      await expect(page.getByText('修改密码', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('双重验证（MFA）').first()).toBeVisible();
      await expect(page.getByText('注销账号', { exact: true }).first()).toBeVisible();
    });
  } finally {
    await cleanup(page, created, notificationSent ? notificationTitle : undefined);
  }

  await test.step('10. 退出登录回到登录页，受保护页再次访问被重定向', async () => {
    await page.locator('.user-menu-trigger').first().click();
    await page.locator('.el-dropdown-menu:visible .el-dropdown-menu__item').filter({ hasText: '退出登录' }).click();
    const confirm = page.locator('.el-message-box');
    await expect(confirm).toBeVisible({ timeout: 10_000 });
    await confirm.locator('.el-button--primary').click();
    await page.waitForURL(/\/login/, { timeout: 20_000 });
    await expect(page.locator('form').first()).toBeVisible();

    await page.goto('/Admin/User');
    await page.waitForURL(/\/login/, { timeout: 20_000 });
    await expect(page.locator('form').first().locator('input[type="password"]')).toBeVisible();
  });
});
