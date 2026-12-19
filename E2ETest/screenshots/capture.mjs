/**
 * README 界面截图采集脚本（Soybean 皮肤）
 *
 * 用法：
 *   1. 构建皮肤前端：cd NewLife.Cube.Soybean/web && pnpm build
 *   2. 构建宿主：dotnet build UserCenter/UserCenter.csproj（把 wwwroot 嵌入程序集）
 *   3. 启动 UserCenter（默认 http://localhost:7126，可用 E2E_PORT / E2E_BASE_URL 覆盖）
 *   4. cd E2ETest && node screenshots/capture.mjs
 *
 * 产物：Doc/screenshots/{zh-CN,en-US}/*.png（桌面 1728×900，移动 390×844）
 * 语言：默认采集 zh-CN 与 en-US 两套，通过 localStorage 预置语言，真实切换后重截。
 * 说明：薄宿主已移除演示实体，列表/表单改用真实的用户实体；演示数据写接口后清理。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Doc', 'screenshots');

const BASE = process.env.E2E_BASE_URL || `http://localhost:${process.env.E2E_PORT || 7126}`;
const LANGS = (process.env.SHOT_LANGS || 'zh-CN,en-US')
  .split(',')
  .map(item => item.trim())
  .filter(Boolean);

const LANG_KEY = 'HY_lang';
const THEME_KEY = 'HY_themeSettings';
const TOKEN_KEY = 'HY_token';

const DESKTOP = { width: 1728, height: 900 };
const MOBILE = { width: 390, height: 844 };

const ADMIN_USER = process.env.E2E_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS || 'admin';

// 演示账号用 demo. 前缀，避免与真实账号冲突；旧版本脚本按中文姓名写入的数据一并清理
const SEED_USERS = [
  { Name: 'demo.zhangming', Password: 'e2e12345', DisplayName: '张明', Sex: 1, Age: 28, Mobile: '13800000001', Enable: true },
  { Name: 'demo.lijing', Password: 'e2e12345', DisplayName: '李静', Sex: 2, Age: 32, Mobile: '13800000002', Enable: true },
  { Name: 'demo.wanghao', Password: 'e2e12345', DisplayName: '王浩', Sex: 1, Age: 35, Mobile: '13800000003', Enable: true },
  { Name: 'demo.zhaoxue', Password: 'e2e12345', DisplayName: '赵雪', Sex: 2, Age: 26, Mobile: '13800000004', Enable: true }
];
const SEED_NAMES = [...SEED_USERS.map(user => user.Name), '张明', '李静', '王浩', '赵雪'];

const AI_QUESTION = {
  'zh-CN': '分析当前用户数据',
  'en-US': 'Analyze the current user data'
};

const AI_ANSWER = {
  'zh-CN': [
    '## 用户数据概览',
    '',
    '当前列表共 **4** 名用户，平均年龄 30.3 岁，全部处于启用状态。',
    '',
    '| 指标 | 数值 |',
    '| --- | --- |',
    '| 用户总数 | 4 |',
    '| 平均年龄 | 30.3 |',
    '| 启用比例 | 100% |',
    '',
    '> 建议按角色与部门维度继续下钻，定位长期未登录账号。'
  ].join('\n'),
  'en-US': [
    '## User overview',
    '',
    'The current list has **4** users with an average age of 30.3, all enabled.',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    '| Users | 4 |',
    '| Average age | 30.3 |',
    '| Enabled | 100% |',
    '',
    '> Drill down by role and department to find accounts that have not signed in for a long time.'
  ].join('\n')
};

const AI_HEADING = {
  'zh-CN': '用户数据概览',
  'en-US': 'User overview'
};

const log = (...args) => console.log('[shots]', ...args);

async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(ms);
}

/** 演示站部分图片指向外网，离线时会渲染成破图；截图前隐藏加载失败的 img */
async function hideBrokenImages(page) {
  await page
    .evaluate(() => {
      document.querySelectorAll('img').forEach(img => {
        if (!img.complete || img.naturalWidth === 0) img.style.visibility = 'hidden';
      });
    })
    .catch(() => {});
}

async function shot(page, lang, name, clip) {
  await hideBrokenImages(page);
  await page.evaluate(() => document.fonts?.ready).catch(() => {});

  const dir = path.join(OUT_ROOT, lang);
  fs.mkdirSync(dir, { recursive: true });

  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', ...(clip ? { clip } : {}) });

  const size = fs.statSync(file).size;
  log(`${lang}/${name}.png ${(size / 1024).toFixed(0)} KB`);
  return { name, file, size };
}

/** 登录卡片只保留卡片与少量留白，避免整页截图在 README 中过小 */
async function shotLogin(page, lang) {
  const card = page.locator('.login-card').first();
  const box = await card.boundingBox().catch(() => null);
  if (!box) return shot(page, lang, 'login');

  const pad = 48;
  const viewport = page.viewportSize();
  const clip = {
    x: Math.max(0, Math.round(box.x - pad)),
    y: Math.max(0, Math.round(box.y - pad)),
    width: Math.round(box.width + pad * 2),
    height: Math.round(box.height + pad * 2)
  };
  if (viewport) {
    clip.width = Math.min(clip.width, viewport.width - clip.x);
    clip.height = Math.min(clip.height, viewport.height - clip.y);
  }
  return shot(page, lang, 'login', clip);
}

async function getToken(page) {
  const raw = await page.evaluate(key => localStorage.getItem(key), TOKEN_KEY);
  if (!raw) return '';
  try {
    return String(JSON.parse(raw));
  } catch {
    return raw.replace(/^"|"$/g, '');
  }
}

async function authHeaders(page) {
  const token = await getToken(page);
  if (!token) throw new Error('登录响应缺少访问令牌');
  return { Authorization: `Bearer ${token}` };
}

async function login(page) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });

  const form = page.locator('form').first();
  await form.waitFor({ state: 'visible', timeout: 30_000 });
  await settle(page, 700);

  await form.locator('input').first().fill(ADMIN_USER);
  await form.locator('input[type="password"]').fill(ADMIN_PASS);
  await form.locator('button.el-button--primary').first().click();

  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30_000 });
  await page.locator('.workbench').waitFor({ state: 'visible', timeout: 60_000 });

  // 登录成功通知会遮住右上角，等待自动消失
  await page.locator('.el-notification').first().waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => {});
  await settle(page, 900);
}

async function seed(page) {
  await cleanupSeed(page);

  for (const user of SEED_USERS) {
    const res = await page.request.post('/api/Admin/User', { data: user });
    if (!res.ok()) log(`seed failed: ${user.Name} HTTP ${res.status()}`);
  }

  // 实体缓存可能滞后，轮询到 4 名演示用户全部可见
  for (let i = 0; i < 40; i++) {
    const res = await page.request.get('/api/Admin/User?pageIndex=1&pageSize=100');
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : json?.data?.rows ?? [];
    const hits = (Array.isArray(rows) ? rows : []).filter(row => SEED_USERS.some(user => user.Name === (row?.name ?? row?.Name)));
    if (hits.length >= SEED_USERS.length) return;
    await page.waitForTimeout(250);
  }

  throw new Error('演示用户数据未能在列表接口中出现');
}

/** 删除演示用户（含旧版脚本写入的中文姓名数据） */
async function cleanupSeed(page) {
  const list = await page.request.get('/api/Admin/User?pageIndex=0&pageSize=200');
  if (!list.ok()) return;

  const json = await list.json();
  const data = json?.data;
  const rows = Array.isArray(data) ? data : data?.rows ?? [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const name = row?.name ?? row?.Name;
    const id = row?.id ?? row?.Id;
    if (id != null && SEED_NAMES.includes(name)) await page.request.delete(`/api/Admin/User/${id}`);
  }
}

/** 在用户新增弹窗中按标签填入演示内容（占位符与标签随界面语言变化，中英文都尝试） */
async function fillUserForm(page, dialog) {
  const fillByLabel = async (pattern, value) => {
    const item = dialog.locator('.el-form-item').filter({ hasText: pattern }).first();
    if (!(await item.count())) return;
    const input = item.locator('input:not([type="hidden"]):visible').first();
    if (await input.count()) await input.fill(value).catch(() => {});
  };

  await fillByLabel(/用户名|User name|Username/i, 'demo.chenxiaoyu');
  await fillByLabel(/密码|Password/i, 'e2e12345');
  await fillByLabel(/昵称|Display name|DisplayName/i, '陈小雨');
  await fillByLabel(/年龄|Age/i, '18');
  await fillByLabel(/手机|Mobile/i, '13800138000');
  await fillByLabel(/邮件|邮箱|Mail/i, 'e2e@example.com');
}

/** 确保服务端 AI 开关为开启状态（开发环境默认已开启，仍按配置链路兜底） */
async function enableAi(page) {
  const headers = await authHeaders(page);
  const res = await page.request.get('/api/Admin/Cube', { headers });
  if (!res.ok()) return;

  const json = await res.json();
  const data = json?.data;
  if (data && data.aiSwitch !== true) {
    data.aiSwitch = true;
    await page.request.put('/api/Admin/Cube', { headers, data });
  }
}

/** 拦截 AI 对话接口，返回规范 SSE 事件，避免依赖真实模型 */
async function mockAi(page, lang) {
  await page.route('**/Ai/AiChat', async route => {
    const events = [
      { type: 'tool_call_start', toolCallId: 't1', name: 'query_data' },
      { type: 'tool_call_done', toolCallId: 't1', name: 'query_data', result: '{"count":4}' },
      { type: 'content_delta', content: AI_ANSWER[lang] ?? AI_ANSWER['zh-CN'] },
      { type: 'message_done' }
    ];
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('')
    });
  });
}

/** 工作台监控曲线每 5 秒追加一个点，至少三个点后再截图 */
async function waitMonitor(page) {
  await page.waitForFunction(
    () => {
      const line = document.querySelector('.monitor__line--cpu');
      if (!line) return false;
      const points = (line.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean);
      return points.length >= 3;
    },
    { timeout: 30_000 }
  );
}

async function gotoWorkbench(page) {
  await page.goto('/workbench', { waitUntil: 'domcontentloaded' });
  await page.locator('.workbench').waitFor({ state: 'visible', timeout: 60_000 });
  await waitMonitor(page);
  await settle(page, 900);
}

async function createDesktopContext(browser, lang) {
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: DESKTOP,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    locale: lang,
    colorScheme: 'light'
  });
  await context.addInitScript(
    ([langKey, themeKey, value]) => {
      try {
        window.localStorage.setItem(langKey, JSON.stringify(value));
        // 主图统一浅色；暗色图会在运行中写入 dark 并重载，条件判断避免被重置
        if (!window.localStorage.getItem(themeKey)) {
          window.localStorage.setItem(themeKey, JSON.stringify({ themeScheme: 'light' }));
        }
      } catch {
        /* ignore */
      }
    },
    [LANG_KEY, THEME_KEY, lang]
  );
  return context;
}

/** 登录页、工作台、列表、表单、用户详情、用户中心 */
async function captureMain(browser, lang) {
  const shots = [];
  const context = await createDesktopContext(browser, lang);
  const page = await context.newPage();

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('.login-card').waitFor({ state: 'visible', timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shotLogin(page, lang));

  await login(page);

  // 首页 / 工作台：统计卡片 + 监控曲线
  await gotoWorkbench(page);
  shots.push(await shot(page, lang, 'workbench'));

  // 用户列表（带演示数据）
  await seed(page);
  await page.goto('/Admin/User', { waitUntil: 'domcontentloaded' });
  await page.locator('.entity-list').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('.entity-list__table .el-table__body tr').first().waitFor({ state: 'visible', timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shot(page, lang, 'list'));

  // 新增弹窗表单：默认落在“基础信息”页签，展示三列宽弹窗
  const addButton = page.locator('.entity-list .el-card__header button.el-button--primary').first();
  await addButton.click();
  const dialog = page.locator('.el-dialog:visible');
  await dialog.locator('.entity-form').waitFor({ state: 'visible', timeout: 20_000 });
  const basicTab = dialog.locator('.el-tabs__item').filter({ hasText: /基础信息|Basic/ }).first();
  if (await basicTab.count()) await basicTab.click();
  await fillUserForm(page, dialog);
  await page.mouse.move(0, 0);
  await settle(page, 700);
  shots.push(await shot(page, lang, 'form'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});

  // 用户详情：UserNav 管理员上下文（用户摘要 + 六项导航）+ 保留的页内关联 Tabs
  await page.goto('/Admin/User', { waitUntil: 'domcontentloaded' });
  await page.locator('.entity-list').waitFor({ state: 'visible', timeout: 30_000 });
  const detailRow = page.locator('.entity-list__table .el-table__body tr').first();
  await detailRow.waitFor({ state: 'visible', timeout: 30_000 });
  await detailRow.getByRole('button', { name: /详情|Detail/i }).click();
  await page.waitForURL(/\/Admin\/User\/Detail\/\d+/, { timeout: 30_000 });
  await page.locator('.user-detail').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('[data-testid="user-nav"]').waitFor({ state: 'visible', timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shot(page, lang, 'user-detail'));

  // 用户中心：安全设置
  await page.goto('/profile/security', { waitUntil: 'domcontentloaded' });
  await page.locator('.security-page').waitFor({ state: 'visible', timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shot(page, lang, 'user-center'));

  await cleanupSeed(page).catch(() => {});
  await context.close();
  return shots;
}

/** AI 助手与暗色主题：独立上下文，避免沿用其他页面的标签页 */
async function captureAiAndDark(browser, lang) {
  const shots = [];
  const context = await createDesktopContext(browser, lang);
  const page = await context.newPage();

  await login(page);
  await enableAi(page);
  await mockAi(page, lang);
  await gotoWorkbench(page);

  const trigger = page.locator('.ai-assistant__trigger');
  await trigger.waitFor({ state: 'visible', timeout: 20_000 });
  await trigger.click();
  const panel = page.locator('.ai-assistant__panel');
  await panel.waitFor({ state: 'visible', timeout: 10_000 });
  await panel.locator('textarea').first().fill(AI_QUESTION[lang] ?? AI_QUESTION['zh-CN']);
  await page.waitForTimeout(150);
  await panel.locator('.ai-assistant__send').click();
  const bubble = panel.locator('.ai-message--assistant .ai-message__bubble').last();
  await bubble.getByText(AI_HEADING[lang] ?? AI_HEADING['zh-CN']).waitFor({ state: 'visible', timeout: 20_000 });
  await panel.locator('.ai-assistant__body').evaluate(el => {
    el.scrollTop = 0;
  });
  await settle(page, 600);
  shots.push(await shot(page, lang, 'ai-assistant'));
  await panel.locator('.ai-assistant__header .el-button').last().click();
  await panel.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});

  // 暗色主题：写入偏好后重载
  await page.evaluate(key => window.localStorage.setItem(key, JSON.stringify({ themeScheme: 'dark' })), THEME_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), { timeout: 20_000 });
  await page.locator('.workbench').waitFor({ state: 'visible', timeout: 60_000 });
  await waitMonitor(page);
  await settle(page, 900);
  shots.push(await shot(page, lang, 'dark'));

  await context.close();
  return shots;
}

/** 移动端：390×844 首页 */
async function captureMobile(browser, lang) {
  const shots = [];
  const mobileContext = await browser.newContext({
    baseURL: BASE,
    viewport: MOBILE,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    ignoreHTTPSErrors: true,
    locale: lang,
    colorScheme: 'light'
  });
  await mobileContext.addInitScript(
    ([langKey, themeKey, value]) => {
      try {
        window.localStorage.setItem(langKey, JSON.stringify(value));
        window.localStorage.setItem(themeKey, JSON.stringify({ themeScheme: 'light' }));
      } catch {
        /* ignore */
      }
    },
    [LANG_KEY, THEME_KEY, lang]
  );

  const mobilePage = await mobileContext.newPage();
  await login(mobilePage);
  await mobilePage.locator('.workbench').waitFor({ state: 'visible', timeout: 60_000 });
  await waitMonitor(mobilePage);
  await settle(mobilePage, 1200);
  shots.push(await shot(mobilePage, lang, 'mobile'));

  await mobileContext.close();
  return shots;
}

async function captureLanguage(browser, lang) {
  log(`语言：${lang}`);
  const shots = [];

  shots.push(...(await captureMain(browser, lang)));
  shots.push(...(await captureAiAndDark(browser, lang)));
  shots.push(...(await captureMobile(browser, lang)));

  return shots;
}

(async () => {
  log(`服务地址：${BASE}`);
  const browser = await chromium.launch();
  const all = [];
  try {
    for (const lang of LANGS) {
      all.push(...(await captureLanguage(browser, lang)));
    }
  } finally {
    await browser.close();
  }

  const total = all.reduce((sum, item) => sum + item.size, 0);
  log(`完成：${all.length} 张，合计 ${(total / 1024 / 1024).toFixed(2)} MB`);
})();
