import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '../../NewLife.Cube.Soybean/web');

const longRemark =
  '本页面用于演示列表页头右侧的长菜单描述，窄屏下应省略显示而不是撑破布局；这段文字会重复多次以触发省略号。'.repeat(3);

const menuTree = [
  {
    id: 1,
    name: 'Admin',
    displayName: '系统管理',
    url: '/Admin',
    visible: true,
    remark: '系统入口',
    children: [
      {
        id: 11,
        name: 'UserHidden',
        displayName: '隐藏用户',
        url: '/Admin/User',
        visible: false,
        remark: '隐藏菜单描述'
      },
      {
        id: 12,
        name: 'User',
        displayName: '用户管理',
        url: '/Admin/User',
        visible: true,
        remark: longRemark
      },
      {
        id: 13,
        name: 'NoRemark',
        displayName: '无描述页',
        url: '/Admin/NoRemark',
        visible: true,
        remark: '   '
      },
      {
        id: 14,
        name: 'SmsConfig',
        displayName: '短信通道',
        url: '/Admin/SmsConfig',
        visible: false,
        remark: '短信发送通道配置'
      },
      // 接口字段大小写不一致：设置中心隐藏菜单用 PascalCase 下发
      {
        Id: 15,
        Name: 'MailConfig',
        DisplayName: '邮件服务',
        Url: '/Admin/MailConfig',
        Visible: false,
        Remark: '邮件发送服务配置'
      }
    ]
  }
];

const userInfo = {
  id: 1,
  name: 'admin',
  displayName: '管理员',
  roleName: '管理员',
  online: true,
  enable: true,
  permission: '*',
  enableTenant: false,
  isSystemAdmin: false,
  tenantId: 0,
  tenantMode: 0
};

const site = {
  name: '魔方用户中心',
  logo: '',
  copyright: '© mock',
  language: {
    current: 'zh-CN',
    default: 'zh-CN',
    locked: false,
    options: [{ name: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese' }]
  },
  features: { ai: { enabled: false }, menuSearch: true }
};

function pageMeta(displayName: string, enableToolbar = false) {
  return {
    entity: { name: displayName, displayName },
    setting: { enableToolbar, enableSelect: false, enableFooter: false, isReadOnly: false },
    list: [
      { name: 'Id', displayName: '编号', typeName: 'Int32', primaryKey: true },
      { name: 'Name', displayName: '名称', typeName: 'String' }
    ],
    form: [],
    search: []
  };
}

/** 本测试用到的实体接口（小写控制器名 → 实体显示名）：设置中心 Tab 标题与用户详情关联列表 */
const entityTitles: Record<string, string> = {
  user: '用户',
  noremark: '无描述页',
  core: '核心配置',
  sys: '系统配置',
  star: '星尘配置',
  xcode: '数据配置',
  cube: '魔方配置',
  smsconfig: '短信配置',
  mailconfig: '邮件配置',
  oauthconfig: 'OAuth配置',
  accessrule: '访问规则',
  userconnect: '绑定',
  usertoken: '令牌',
  useronline: '会话',
  log: '日志',
  oauthlog: 'OAuth日志',
  notificationrecord: '通知'
};

/** 用户详情页内嵌的关联列表：打开工具栏，验证“嵌入列表无页头标题”时页头容器仍可存在 */
const embeddedEntities = new Set(['userconnect', 'usertoken', 'useronline', 'log', 'oauthlog', 'notificationrecord']);

/** 与 vite.config.ts 开发代理一致的接口前缀（含无尾斜杠的精确路径），统一小写比较 */
const apiPrefixes = [
  '/api',
  '/auth',
  '/sso',
  '/mfa',
  '/oauth',
  '/ai',
  '/cube/menutree',
  '/cube/site',
  '/cube/setting',
  '/cube/getaiconfig',
  '/cube/avatar',
  '/notify'
];

/** Vite 自身服务的路径：开发服务器不带代理，这些请求不可能到达后端 */
const viteAssetPrefixes = ['/@vite', '/@id', '/@fs', '/@react-refresh', '/src/', '/node_modules/', '/__'];

const apiResourceTypes = new Set(['fetch', 'xhr', 'eventsource', 'websocket']);

/**
 * 是否按“接口”处理：只拦截 API/XHR/fetch/EventSource/WebSocket，以及图片等子资源落在接口前缀下的请求；
 * 文档导航（HTML）一律放行给 Vite 的 SPA 回退——开发服务器不带代理，到不了后端，/notify 这类合法前端路由也不会被误报
 */
function isApiRequest(lowerPath: string, resourceType: string) {
  if (resourceType === 'document') return false;
  if (viteAssetPrefixes.some(prefix => lowerPath.startsWith(prefix))) return false;
  if (apiResourceTypes.has(resourceType)) return true;
  return apiPrefixes.some(prefix => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`));
}

const listPage = {
  code: 0,
  data: [{ Id: 1, Name: '张三' }],
  page: { pageIndex: 1, pageSize: 20, totalCount: 1 }
};

interface DevServer {
  listen(): Promise<unknown>;
  close(): Promise<void>;
}

interface ViteModule {
  createServer(config: Record<string, unknown>): Promise<DevServer>;
  loadConfigFromFile(
    env: { command: 'serve' | 'build'; mode: string },
    configFile: string,
    root: string,
    logLevel?: undefined,
    logger?: undefined,
    configLoader?: 'bundle' | 'runner' | 'native'
  ): Promise<{ config: Record<string, unknown> } | null>;
}

let server: DevServer | undefined;
let baseURL = '';
let viteCacheDir = '';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const address = socket.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      socket.close(() => (port ? resolve(port) : reject(new Error('无法分配随机端口'))));
    });
  });
}

/**
 * Vite 缓存目录：必须在系统临时目录下，且不存在或为空——绝不写共享的 node_modules。
 * 默认每次运行新建独占目录；可用 E2E_VITE_CACHE_DIR 指定（同样受上述约束）。
 */
async function prepareViteCacheDir(): Promise<string> {
  const tmpRoot = path.resolve(os.tmpdir());
  const requested = process.env.E2E_VITE_CACHE_DIR;
  const dir = requested ? path.resolve(requested) : await fs.mkdtemp(path.join(tmpRoot, 'cube-soybean-mock-vite-'));

  const normalize = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
  const relative = path.relative(normalize(tmpRoot), normalize(dir));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`E2E_VITE_CACHE_DIR 必须位于系统临时目录 ${tmpRoot} 之下：${dir}`);
  }

  const entries = await fs.readdir(dir).catch(() => undefined);
  if (entries && entries.length > 0) {
    throw new Error(`E2E_VITE_CACHE_DIR 必须不存在或为空目录：${dir}`);
  }
  await fs.mkdir(dir, { recursive: true });

  return dir;
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

/**
 * 在浏览器上下文级别拦截全部 API（含弹窗页）；
 * 未登记接口与外部网络请求都记录并显式失败，页面脚本错误也一并记录
 */
async function watchContext(context: BrowserContext) {
  const unknown: string[] = [];
  const external: string[] = [];
  const pageErrors: string[] = [];

  await context.addInitScript(() => {
    // about:blank 等不透明来源的文档不允许访问 localStorage
    try {
      localStorage.setItem('HY_token', JSON.stringify('mock-token'));
      localStorage.setItem('HY_lang', JSON.stringify('zh-CN'));
    } catch {
      // ignore
    }
  });

  const watchPage = (page: Page) => page.on('pageerror', error => pageErrors.push(error.message));
  context.pages().forEach(watchPage);
  context.on('page', watchPage);

  // 同源 WebSocket 只放行 Vite HMR（带 token 参数）；其余按未知接口处理
  await context.routeWebSocket(/.*/, ws => {
    const url = new URL(ws.url());
    if (url.host === new URL(baseURL).host && url.searchParams.has('token')) {
      ws.connectToServer();
      return;
    }
    unknown.push(`WS ${url.pathname}${url.search}`);
    ws.close({ code: 1008, reason: 'unmocked websocket' });
  });

  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());

    // 图标集 CDN 不访问外网：直接返回空图标集，避免测试环境产生外部请求
    if (url.hostname === 'api.iconify.design' || url.hostname === 'api2.iconify.design') {
      return fulfillJson(route, {});
    }

    if (url.origin !== baseURL) {
      external.push(url.href);
      await route.abort('blockedbyclient');
      return;
    }

    const pathname = decodeURIComponent(url.pathname);
    const lower = pathname.toLowerCase();
    if (!isApiRequest(lower, request.resourceType())) {
      await route.continue();
      return;
    }

    const method = request.method().toUpperCase();
    const key = `${method.toLowerCase()} ${lower}`;

    if (key === 'get /auth/info') return fulfillJson(route, { code: 0, data: userInfo });
    if (key === 'get /cube/menutree') return fulfillJson(route, { code: 0, data: menuTree });
    if (key === 'get /cube/site') return fulfillJson(route, { code: 0, data: site });
    if (key === 'get /cube/getaiconfig') return fulfillJson(route, { code: 0, data: { AISwitch: false } });
    if (key === 'get /notify/count') return fulfillJson(route, { code: 0, data: { count: 0 } });
    if (key === 'get /notify/recent') return fulfillJson(route, { code: 0, data: [] });
    // 铃铛挂载即启动实时流；空票据让重连退避后降级，不产出未知请求
    if (key === 'post /notify/streamticket') return fulfillJson(route, { code: 0, data: { ticket: '' } });
    // 列表挂载会探测 /charts；无图表数据时返回空数组，入口不渲染
    if (/^get \/api\/admin\/[a-z]+\/charts$/.test(key)) return fulfillJson(route, { code: 0, data: [] });

    const entity = /^get \/api\/admin\/([a-z]+)(\/meta|\/1)?$/.exec(key);
    const entityName = entity?.[1] ?? '';
    if (entityName && entityName in entityTitles) {
      if (entity?.[2] === '/meta') {
        const meta = pageMeta(entityTitles[entityName], embeddedEntities.has(entityName));
        return fulfillJson(route, { code: 0, data: meta });
      }
      if (entity?.[2] === '/1') {
        return fulfillJson(route, { code: 0, data: { Id: 1, Name: 'zhangsan', DisplayName: '张三' } });
      }
      return fulfillJson(route, listPage);
    }

    unknown.push(`${method} ${url.pathname}${url.search}`);
    await fulfillJson(route, { code: -1, message: `unmocked ${method} ${url.pathname}` }, 500);
  });

  return { unknown, external, pageErrors };
}

type RequestLog = Awaited<ReturnType<typeof watchContext>>;

/** 打开列表页并等待其渲染；失败时带上请求日志与页面错误便于区分“应用故障”与“冷启动” */
async function gotoList(page: Page, requests: RequestLog, routePath: string, timeout = 30_000) {
  await page.goto(`${baseURL}${routePath}`, { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('.entity-list').first()).toBeVisible({ timeout });
  } catch (error) {
    throw new Error(
      `列表页未渲染：${routePath}\n未知接口：${requests.unknown.join(', ') || '无'}\n页面错误：${requests.pageErrors.join(' | ') || '无'}\n${String(error)}`
    );
  }
}

async function openList(page: Page, routePath: string, timeout = 30_000): Promise<RequestLog> {
  const requests = await watchContext(page.context());
  await gotoList(page, requests, routePath, timeout);

  return requests;
}

/** 请求日志的无序比较：保留重复项，不受并行请求换序影响 */
function expectSameRequests(actual: string[], expected: string[], message?: string) {
  expect([...actual].sort(), message).toEqual([...expected].sort());
}

/** 等到网络空闲（可观察状态）后确认没有未登记接口、外部请求与页面脚本错误 */
async function expectCleanRequests(page: Page, requests: RequestLog) {
  await page.waitForLoadState('networkidle');
  expectSameRequests(requests.unknown, [], `未知接口请求：${requests.unknown.join(', ')}`);
  expectSameRequests(requests.external, [], `外部网络请求：${requests.external.join(', ')}`);
  expectSameRequests(requests.pageErrors, [], `页面脚本错误：${requests.pageErrors.join(' | ')}`);
}

test.beforeAll(async ({ browser }) => {
  // 冷缓存时 Vite 依赖预构建很慢，且会在页面加载过程中触发整页重载
  test.setTimeout(300_000);

  const viteEntry = pathToFileURL(path.join(webRoot, 'node_modules/vite/dist/node/index.js')).href;
  const vite = (await import(viteEntry)) as ViteModule;

  const port = await freePort();
  viteCacheDir = await prepareViteCacheDir();
  const previousCwd = process.cwd();
  process.chdir(webRoot);
  try {
    // runner 方式在内存中转译配置，不会像默认 bundle 方式那样把临时文件写进共享 node_modules/.vite-temp
    const loaded = await vite.loadConfigFromFile(
      { command: 'serve', mode: 'test' },
      path.join(webRoot, 'vite.config.ts'),
      webRoot,
      undefined,
      undefined,
      'runner'
    );
    if (!loaded) throw new Error('无法加载 vite.config.ts');

    // 不继承开发服务器配置（含到后端的代理）：mock 下任何同源接口都只能由 Playwright 拦截，不会被转发
    server = await vite.createServer({
      ...loaded.config,
      configFile: false,
      root: webRoot,
      mode: 'test',
      cacheDir: viteCacheDir,
      server: { host: '127.0.0.1', port, strictPort: true, open: false }
    });
    await server.listen();
  } finally {
    process.chdir(previousCwd);
  }

  baseURL = `http://127.0.0.1:${port}`;

  // 预热：先让 Vite 依赖预构建完成（该阶段允许经 HMR 重载页面，日志忽略），再严格检查一遍请求日志与页面错误
  const routes = ['/Admin/User', '/Admin/SmsConfig', '/Admin/User/Detail/1?tab=binds'];
  const context = await browser.newContext();
  try {
    const requests = await watchContext(context);

    for (const routePath of routes) {
      const page = await context.newPage();
      await gotoList(page, requests, routePath, 120_000);
      await page.waitForLoadState('networkidle');
      await page.close();
    }

    requests.unknown.length = 0;
    requests.external.length = 0;
    requests.pageErrors.length = 0;

    for (const routePath of routes) {
      const page = await context.newPage();
      await gotoList(page, requests, routePath, 60_000);
      await expectCleanRequests(page, requests);
      await page.close();
    }
  } finally {
    await context.close();
  }
});

test.afterAll(async () => {
  await server?.close();
  server = undefined;
  if (viteCacheDir) await fs.rm(viteCacheDir, { recursive: true, force: true });
});

test('列表页头显示 MenuTree 匹配的菜单名与 remark，且精确 URL 优先', async ({ page }) => {
  // mock 菜单树里隐藏的 /Admin/User 排在同址可见菜单之前：页头按清单规则“同址可见优先、隐藏仅兜底”取可见项
  // （路由/侧栏按树内首个同址项去重属既有行为，页头不跟随）
  const requests = await openList(page, '/Admin/User');

  await expect(page.locator('.entity-list__title')).toHaveText('用户管理');
  await expect(page.locator('.entity-list__remark')).toHaveText(longRemark);

  await expectCleanRequests(page, requests);
});

test('从菜单真实导航到无 remark 页面时，右侧描述不渲染', async ({ page }) => {
  const requests = await openList(page, '/Admin/User');

  await page.locator('.el-menu').getByText('系统管理', { exact: true }).click();
  await page.locator('.el-menu').getByText('无描述页', { exact: true }).click();

  await expect(page).toHaveURL(/\/Admin\/NoRemark$/);
  await expect(page.locator('.entity-list__title')).toHaveText('无描述页');
  await expect(page.locator('.entity-list__remark')).toHaveCount(0);

  await expectCleanRequests(page, requests);
});

test('设置中心 Tab 页内切换（短信→邮件）后，页头随当前列表实体更新', async ({ page }) => {
  const requests = await openList(page, '/Admin/SmsConfig');

  await expect(page).toHaveURL(/\/Admin\/SmsConfig$/);
  await expect(page.locator('.entity-list__title')).toHaveText('短信通道');
  await expect(page.locator('.entity-list__remark')).toHaveText('短信发送通道配置');

  await page.getByRole('tab', { name: '邮件配置' }).click();

  // 页内切换不改路由，页头仍要换成邮件配置菜单（接口字段为 PascalCase）
  await expect(page).toHaveURL(/\/Admin\/SmsConfig$/);
  await expect(page.locator('.entity-list__title')).toHaveText('邮件服务');
  await expect(page.locator('.entity-list__remark')).toHaveText('邮件发送服务配置');
  await expect(page.locator('.entity-list__title')).toHaveCount(1);

  await page.getByRole('tab', { name: '短信配置' }).click();
  await expect(page.locator('.entity-list__title')).toHaveText('短信通道');
  await expect(page.locator('.entity-list__remark')).toHaveText('短信发送通道配置');

  await expectCleanRequests(page, requests);
});

test('用户详情内嵌列表不渲染页头标题与描述', async ({ page }) => {
  const requests = await openList(page, '/Admin/User/Detail/1?tab=binds');

  const embedded = page.locator('.user-detail .entity-list');
  await expect(embedded.first()).toBeVisible();
  // 内嵌列表的工具栏仍在，但没有标题/描述
  await expect(embedded.first().locator('.entity-list__toolbar')).toBeVisible();
  await expect(page.locator('.user-detail .entity-list__heading')).toHaveCount(0);
  await expect(page.locator('.user-detail .entity-list__title')).toHaveCount(0);
  await expect(page.locator('.user-detail .entity-list__remark')).toHaveCount(0);

  await expectCleanRequests(page, requests);
});

test('同源接口的大小写/无尾斜杠变体、弹窗页与图片子资源都不会被放行或转发到后端', async ({ page }) => {
  const requests = await openList(page, '/Admin/User');
  await page.waitForLoadState('networkidle');
  expectSameRequests(requests.unknown, []);

  const fetchPaths = ['/Auth', '/AUTH/Unknown', '/api', '/Api/Admin/Ghost', '/Cube/MenuTree/Extra', '/Cube/Setting'];
  const statuses = await page.evaluate(
    async paths => Promise.all(paths.map(async item => (await fetch(item)).status)),
    fetchPaths
  );
  expect(statuses).toEqual(fetchPaths.map(() => 500));

  // 接口前缀下的图片子资源同样被拦截
  await page.evaluate(
    () =>
      new Promise<void>(resolve => {
        const image = new Image();
        image.onerror = () => resolve();
        image.onload = () => resolve();
        image.src = '/Cube/Avatar?id=1';
      })
  );

  // 弹窗页属于同一浏览器上下文，同样受拦截
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => {
      window.open('/Admin/User');
    })
  ]);
  await popup.waitForLoadState('domcontentloaded');
  expect(await popup.evaluate(async () => (await fetch('/Api/Popup')).status)).toBe(500);

  expectSameRequests(requests.unknown, [
    ...fetchPaths.map(item => `GET ${item}`),
    'GET /Cube/Avatar?id=1',
    'GET /Api/Popup'
  ]);
  expectSameRequests(requests.external, []);
});

test('合法前端路由的文档导航（如 /notify）不会被当作接口误报 500', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const requests = await watchContext(context);
    const page = await context.newPage();

    for (const item of ['/notify', '/Auth', '/OAUTH/Callback']) {
      const response = await page.goto(`${baseURL}${item}`, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), item).toBe(200);
      expect(response?.headers()['content-type'], item).toContain('text/html');
    }

    // 页面启动后的接口请求另当别论，这里只确认文档导航本身没有被记录为未知接口
    expect(requests.unknown).not.toContain('GET /notify');
    expect(requests.unknown).not.toContain('GET /Auth');
    expect(requests.unknown).not.toContain('GET /OAUTH/Callback');
  } finally {
    await context.close();
  }
});

test('长 remark 在窄屏下省略且页面不横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = await openList(page, '/Admin/User');

  const remark = page.locator('.entity-list__remark');
  await expect(remark).toBeVisible();
  await expect(remark).toHaveText(longRemark);

  const remarkStyle = await remark.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      textOverflow: style.textOverflow,
      whiteSpace: style.whiteSpace,
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth
    };
  });
  expect(remarkStyle.whiteSpace).toBe('nowrap');
  expect(remarkStyle.textOverflow).toBe('ellipsis');
  expect(remarkStyle.scrollWidth).toBeGreaterThan(remarkStyle.clientWidth);

  const overflow = await page.evaluate(() => {
    const distance = (element: Element | null) => (element ? element.scrollWidth - element.clientWidth : 0);
    return {
      header: distance(document.querySelector('.entity-list__header')),
      list: distance(document.querySelector('.entity-list')),
      document: distance(document.documentElement)
    };
  });
  expect(overflow.header).toBeLessThanOrEqual(0);
  expect(overflow.list).toBeLessThanOrEqual(0);
  expect(overflow.document).toBeLessThanOrEqual(0);

  await expectCleanRequests(page, requests);
});
