import { expect, test, type Locator, type Page } from '@playwright/test';

/** 本轮皮肤细节：主题/密度、表单抽屉与草稿、菜单搜索快捷入口、设置未保存态、个人数据导出 */

function searchField(scope: Locator, label: string) {
  return scope
    .locator('.el-form-item')
    .filter({ has: scope.page().locator('.el-form-item__label', { hasText: new RegExp(`^${label}`) }) })
    .first();
}

async function readPrimary(page: Page) {
  return page.evaluate(() => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--el-color-primary').trim();
    const channels = raw.match(/\d+(?:\.\d+)?/g);
    return channels && channels.length >= 3 ? channels.slice(0, 3).join(',') : raw;
  });
}

test.describe('皮肤细节', () => {
  test('主题气质与密度切换生效、刷新保留并可恢复', async ({ page }) => {
    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '主题配置' }).click();
    const drawer = page.locator('.el-drawer:visible');
    await expect(drawer.locator('.theme-family__card').first()).toBeVisible();
    await expect(drawer.locator('.theme-family__card.is-active')).toContainText('清岚');

    await drawer.locator('.theme-family__card').filter({ hasText: '玄素' }).click();
    await expect(drawer.locator('.theme-family__card.is-active')).toContainText('玄素');
    await expect.poll(() => readPrimary(page)).toBe('31,31,29');

    await drawer.getByRole('button', { name: '紧凑', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-skin-density', 'compact');

    // 刷新后气质、密度都由本机偏好恢复
    await page.reload();
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('html')).toHaveAttribute('data-skin-density', 'compact');
    await expect.poll(() => readPrimary(page)).toBe('31,31,29');

    await page.getByRole('button', { name: '主题配置' }).click();
    const again = page.locator('.el-drawer:visible');
    await expect(again.locator('.theme-family__card.is-active')).toContainText('玄素');
    await again.locator('.theme-family__card').filter({ hasText: '清岚' }).click();
    await again.getByRole('button', { name: '舒适', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-skin-density', 'comfortable');
    await expect.poll(() => readPrimary(page)).toBe('44,95,168');
    await again.locator('.el-drawer__close-btn').click();
  });

  test('右侧抽屉表单支持草稿恢复，确认取消后清理草稿', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => localStorage.setItem('HY_formSurface', JSON.stringify('drawer')));
    await page.reload();
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    const draftName = `E2E_DRAFT_${Date.now()}`;
    await page.getByRole('button', { name: '新增' }).click();
    let surface = page.locator('.el-drawer:visible');
    await expect(surface.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
    await searchField(surface, '名称').locator('input').first().fill(draftName);
    await page.waitForTimeout(200);

    // 意外刷新：列表弹窗关闭，但会话草稿应保留
    await page.reload();
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: '新增' }).click();
    surface = page.locator('.el-drawer:visible');
    await expect(surface.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
    await expect(searchField(surface, '名称').locator('input').first()).toHaveValue(draftName);

    // 明确取消：二次确认后清理草稿；再次新增为空表单
    await surface.locator('.entity-form__footer').getByRole('button', { name: '取消', exact: true }).click();
    const confirm = page.locator('.el-message-box');
    await expect(confirm).toBeVisible();
    await confirm.locator('.el-button--primary').click();
    await expect(surface).toBeHidden({ timeout: 15_000 });

    await page.getByRole('button', { name: '新增' }).click();
    const reopened = page.locator('.el-drawer:visible');
    await expect(reopened.locator('.entity-form')).toBeVisible({ timeout: 20_000 });
    await expect(searchField(reopened, '名称').locator('input').first()).toHaveValue('');
    await reopened.locator('.entity-form__footer').getByRole('button', { name: '取消', exact: true }).click();
    await expect(reopened).toBeHidden({ timeout: 15_000 });

    // 恢复默认弹窗，避免影响其它用例
    await page.evaluate(() => localStorage.setItem('HY_formSurface', JSON.stringify('modal')));
  });

  test('Ctrl+K 打开菜单搜索，回车跳转后空输入显示最近使用', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.keyboard.press('Control+K');
    const modal = page.locator('.search-modal:visible');
    await expect(modal).toBeVisible();
    const input = modal.locator('input').first();
    await expect(input).toBeFocused();
    await input.fill('用户');
    const result = modal.locator('.el-scrollbar__view').getByText('用户', { exact: true }).first();
    await expect(result).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.search-modal:visible')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });

    await page.keyboard.press('Control+K');
    const reopened = page.locator('.search-modal:visible');
    await expect(reopened).toBeVisible();
    await expect(reopened.locator('.el-scrollbar__view').getByText('用户', { exact: true }).first()).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('设置中心显示未保存状态并可恢复上次保存', async ({ page }) => {
    await page.goto('/Admin/Cube');
    await expect(page.locator('.settings-page')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.settings-form')).toBeVisible({ timeout: 30_000 });

    const input = page.locator('.settings-form input.el-input__inner:not([readonly]):not([disabled])').first();
    await expect(input).toBeVisible({ timeout: 20_000 });
    const original = await input.inputValue();
    await input.fill(`${original}__draft`);
    await expect(page.locator('[data-testid="settings-dirty-state"]')).toContainText('有未保存修改');

    const restore = page.getByRole('button', { name: '恢复上次保存', exact: true });
    await expect(restore).toBeEnabled();
    await restore.click();
    await expect(page.locator('[data-testid="settings-dirty-state"]')).toContainText('已保存');
    await expect(input).toHaveValue(original);
  });

  test('个人中心可下载本人数据 JSON', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.locator('.profile-page')).toBeVisible({ timeout: 30_000 });
    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
    await page.getByRole('button', { name: '导出个人数据', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/personal-data.*\.json$/i);
  });
});

test.describe('登录租户切换（mock LoginConfig）', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const tenants = [
    { id: 1, code: 'alpha', name: '甲租户' },
    { id: 2, code: 'beta', name: '乙租户' }
  ];

  function loginConfig(code: string) {
    const tenant = tenants.find(item => item.code === code);
    return {
      enableTenant: true,
      code,
      tenantName: tenant?.name ?? '',
      loginShowTenant: true,
      loginTenantSwitch: true,
      tenants,
      login: { password: true, sms: false, mail: false, captcha: false, sendCode: false },
      register: { enabled: false },
      oauth: [],
      security: { passwordComplexity: true, passwordStrength: '^.{5,32}$' }
    };
  }

  test('登录页可切换租户并重拉登录能力', async ({ page }) => {
    await page.route('**/Auth/LoginConfig**', async route => {
      const code = new URL(route.request().url()).searchParams.get('tenant') || 'alpha';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, message: 'ok', data: loginConfig(code) })
      });
    });

    await page.goto('/login?tenant=alpha');
    await expect(page.getByTestId('login-tenant-tip')).toContainText('甲租户');
    await page.getByTestId('login-tenant-switch').click();
    await page
      .locator('.el-select-dropdown:visible .el-select-dropdown__item')
      .filter({ hasText: '乙租户' })
      .click();
    await expect(page.getByTestId('login-tenant-tip')).toContainText('乙租户');
    await expect.poll(() => new URL(page.url()).searchParams.get('tenant')).toBe('beta');
    await expect(page.locator('form').first()).toBeVisible();
  });

  test('非法租户显示配置错误且不渲染登录表单', async ({ page }) => {
    await page.route('**/Auth/LoginConfig**', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 400, message: '租户不存在' })
      })
    );

    await page.goto('/login?tenant=not-exist');
    await expect(page.getByText(/登录配置加载失败/).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('form')).toHaveCount(0);
    await expect(page.getByTestId('login-tenant-tip')).toHaveCount(0);
  });
});
