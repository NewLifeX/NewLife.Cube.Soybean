import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { fieldValue } from './helpers';

/** 读取当前页面的访问令牌后调用需要 Bearer 的接口（Cookie 不适用于 /Auth/Info）。 */
async function apiJson(page: Page, path: string) {
  const token = await page.evaluate(() => {
    try {
      return JSON.parse(window.localStorage.getItem('HY_token') || 'null') as string | null;
    } catch {
      return null;
    }
  });
  expect(token, 'localStorage 中应有 HY_token').toBeTruthy();
  const res = await page.request.get(path, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok(), `GET ${path} -> HTTP ${res.status()}`).toBeTruthy();
  return res.json();
}

function userIdFromDetailUrl(url: string): string {
  const match = /\/Admin\/User\/Detail\/(\d+)/.exec(new URL(url).pathname);
  return match?.[1] ?? '';
}

async function waitNav(page: Page, kind: 'account' | 'user', targetId?: string) {
  const nav = page.locator('[data-testid="user-nav"]');
  await expect(nav).toBeVisible({ timeout: 30_000 });
  await expect(nav).toHaveAttribute('data-user-nav-kind', kind);
  if (targetId) await expect(nav).toHaveAttribute('data-target-id', targetId);
  return nav;
}

test.describe('用户导航（UserNav）', () => {
  test('本人账户：资料 ↔ 账号安全 ↔ 我的租户，激活态正确', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.locator('.profile-page')).toBeVisible({ timeout: 30_000 });

    const nav = await waitNav(page, 'account');
    await expect(nav.locator('[data-user-nav-key="profile"]')).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

    await nav.locator('[data-user-nav-key="security"]').click();
    await expect(page).toHaveURL(/\/profile\/security$/);
    await expect(page.locator('.security-page')).toBeVisible({ timeout: 30_000 });
    await expect(nav.locator('[data-user-nav-key="security"]')).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[data-user-nav-key="security"]')).toHaveClass(/is-active/);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

    const info = await apiJson(page, '/Auth/Info');
    const enableTenant = info?.data?.enableTenant === true;
    if (enableTenant) {
      await expect(nav.locator('[data-user-nav-key="tenants"]')).toBeVisible();
      await nav.locator('[data-user-nav-key="tenants"]').click();
      await expect(page).toHaveURL(/\/profile\/tenants$/);
      await expect(page.locator('.tenants-page')).toBeVisible({ timeout: 30_000 });
      await expect(nav.locator('[data-user-nav-key="tenants"]')).toHaveAttribute('aria-current', 'page');
      // 已打开租户列表时，导航项与页面至少有一项可选；无成员关系的账号显示空态
      await expect(
        page.locator('.tenants-page .el-table__body tr, .tenants-page .el-empty').first()
      ).toBeVisible({ timeout: 20_000 });
    } else {
      await expect(nav.locator('[data-user-nav-key="tenants"]')).toHaveCount(0);
      // 直接访问租户页：开关关闭时仍保留第三项（不因开关短暂消失），页面给出未开启说明
      await page.goto('/profile/tenants');
      await expect(page.locator('.tenants-page')).toBeVisible({ timeout: 30_000 });
      await expect(nav.locator('[data-user-nav-key="tenants"]')).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.tenants-page .el-alert')).toBeVisible();
    }
  });

  test('系统管理员从用户列表进入详情，六项导航保持同一目标并可刷新', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    const firstRow = page.locator('.entity-list__table .el-table__body tr').first();
    await expect(firstRow).toBeVisible({ timeout: 30_000 });

    await firstRow.getByRole('button', { name: '详情' }).click();
    await expect(page).toHaveURL(/\/Admin\/User\/Detail\/\d+/);
    const targetId = userIdFromDetailUrl(page.url());
    expect(targetId).not.toBe('');

    const nav = await waitNav(page, 'user', targetId);
    await expect(page.locator('.user-detail')).toBeVisible({ timeout: 30_000 });
    await expect(nav.locator('[data-user-nav-key]')).toHaveCount(6);
    await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('data-user-nav-key', 'basic');
    // 目标摘要加载成功后显示名称（而不是“用户 #id”）；加载失败时允许回退
    await expect(nav.locator('[data-testid="user-nav-target-name"]')).not.toHaveText(/^用户 #/, {
      timeout: 20_000
    });
    const targetName = (await nav.locator('[data-testid="user-nav-target-name"]').innerText()).trim();
    expect(targetName.length).toBeGreaterThan(0);

    const steps = [
      { key: 'binds', path: '/Admin/UserConnect', api: '/api/Admin/UserConnect', extra: '' },
      { key: 'tokens', path: '/Admin/UserToken', api: '/api/Admin/UserToken', extra: '' },
      { key: 'oauth', path: '/Admin/OAuthLog', api: '/api/Admin/OAuthLog', extra: '' },
      { key: 'logs', path: '/Admin/Log', api: '/api/Admin/Log', extra: '' },
      {
        key: 'notices',
        path: '/Admin/NotificationRecord',
        api: '/api/Admin/NotificationRecord',
        extra: 'channel=InApp'
      }
    ];

    for (const step of steps) {
      const filtered = page.waitForRequest(
        request =>
          request.url().includes(step.api) &&
          request.url().includes(`userId=${targetId}`) &&
          (!step.extra || request.url().includes(step.extra)),
        { timeout: 20_000 }
      );
      await nav.locator(`[data-user-nav-key="${step.key}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${step.path}(\\?|$)`));
      await expect(page.locator('.entity-list').first()).toBeVisible({ timeout: 30_000 });
      await filtered;
      const params = new URL(page.url()).searchParams;
      expect(params.get('userId')).toBe(targetId);
      if (step.extra) expect(params.get('channel')).toBe('InApp');
      await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('data-user-nav-key', step.key);
      await expect(nav).toHaveAttribute('data-target-id', targetId);
      await expect(nav.locator('[data-testid="user-nav-target-name"]')).toHaveText(targetName);

      if (step.key === 'tokens') {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitNav(page, 'user', targetId);
        await expect(page.locator('.entity-list').first()).toBeVisible({ timeout: 30_000 });
        await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveAttribute(
          'data-user-nav-key',
          'tokens'
        );
      }
    }

    // 详情页：旧路径与 ?Id= 查询地址都进入 UserDetailPage 并激活“资料详情”
    await page.goto(`/Admin/User/Detail?Id=${targetId}`);
    await waitNav(page, 'user', targetId);
    await expect(page.locator('.user-detail')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveAttribute(
      'data-user-nav-key',
      'basic'
    );

    // 编辑页：Id 参数同样激活“资料详情”，目标 id 保持
    await page.goto(`/Admin/User/Edit?id=${targetId}`);
    await waitNav(page, 'user', targetId);
    await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveAttribute(
      'data-user-nav-key',
      'basic'
    );

    // 非法编号不显示用户导航
    await page.goto('/Admin/UserToken?userId=abc');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);
    await page.goto('/Admin/UserToken?userId=0');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);
  });

  test('手机 390px：导航横向滚动不撑破页面，键盘可操作', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    // 无关闭页：普通页面不显示 UserNav
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);

    await page.goto('/Admin/User/Detail/1');
    const nav = await waitNav(page, 'user', '1');
    await expect(nav.locator('[data-user-nav-key]')).toHaveCount(6);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const box = await nav.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);

    const scroll = page.locator('.user-nav__scroll');
    const metrics = await scroll.evaluate(el => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth
    }));
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

    const itemBox = await nav.locator('[data-user-nav-key="tokens"]').boundingBox();
    expect(itemBox).not.toBeNull();
    expect(itemBox!.height).toBeGreaterThanOrEqual(40);
    expect(itemBox!.width).toBeGreaterThanOrEqual(36);

    const notices = nav.locator('[data-user-nav-key="notices"]');
    await notices.focus();
    await expect(notices).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/Admin\/NotificationRecord/);
    await expect(page).toHaveURL(/userId=1/);
    await expect(page).toHaveURL(/channel=InApp/);
    await waitNav(page, 'user', '1');
    await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveAttribute(
      'data-user-nav-key',
      'notices'
    );
  });
});

test.describe('非管理员用户上下文边界', () => {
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
        Permission: '16#1,40#1'
      }
    });
    const roleJson = await roleRes.json();
    expect(roleJson.code, JSON.stringify(roleJson)).toBe(0);
    roleId = fieldValue(roleJson.data, 'Id') as number;

    userName = `e2e6u${String(Date.now()).slice(-8)}${Math.random().toString(36).slice(2, 5)}`;
    const userRes = await ctx.post('/api/Admin/User', {
      data: {
        Name: userName,
        DisplayName: userName,
        Password: userPassword,
        Sex: 1,
        Enable: true,
        RoleIds: String(roleId)
      }
    });
    const userJson = await userRes.json();
    expect(userJson.code, JSON.stringify(userJson)).toBe(0);
  });

  test.afterAll(async () => {
    if (userName) {
      const res = await ctx.get('/api/Admin/User', { params: { pageIndex: 1, pageSize: 100, q: userName } });
      const json = await res.json();
      for (const row of json.data ?? []) {
        await ctx.delete(`/api/Admin/User/${fieldValue(row, 'Id')}`).catch(() => undefined);
      }
    }
    if (roleId) await ctx.delete(`/api/Admin/Role/${roleId}`).catch(() => undefined);
    await ctx.dispose();
  });

  test('非管理员用 ?userId= 指向他人时不显示导航，也不能拿到用户上下文', async ({
    browser,
    baseURL
  }) => {
    expect(userName).toBeTruthy();
    const context = await browser.newContext({
      baseURL,
      ignoreHTTPSErrors: true,
      storageState: { cookies: [], origins: [] }
    });
    const page = await context.newPage();
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 30_000 });
    await form.locator('input').first().fill(userName!);
    await form.locator('input[type="password"]').fill(userPassword);
    await form.locator('button.el-button--primary').first().click();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await page.goto('/Admin/Log?userId=1');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);
    await page.goto('/Admin/UserToken?userId=1');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);
    await page.goto('/Admin/User/Detail/1');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveCount(0);
    // 自己的账户页仍是本人上下文（不是管理员上下文）
    await page.goto('/profile');
    await expect(page.locator('[data-testid="user-nav"]')).toHaveAttribute('data-user-nav-kind', 'account');
    await expect(page.locator('[data-testid="user-nav"] [aria-current="page"]')).toHaveAttribute(
      'data-user-nav-key',
      'profile'
    );
    await context.close();
  });
});
