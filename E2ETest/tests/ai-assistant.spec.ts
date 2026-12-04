import { expect, test, type Page } from '@playwright/test';

/** 打开 AI 助手面板（悬浮球依赖异步读取 GetAiConfig，首屏多请求并发时给足等待时间） */
async function openAiPanel(page: Page) {
  const trigger = page.locator('.ai-assistant__trigger');
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  await trigger.click();
  await expect(page.locator('.ai-assistant__panel')).toBeVisible({ timeout: 10_000 });
}

/** 拦截 AI 配置，保证不依赖服务端 AISwitch 设置也能验证浮窗交互 */
async function mockAiEnabled(page: Page, enabled = true) {
  await page.route('**/Cube/GetAiConfig', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 0,
        data: { aiSwitch: enabled, aiPrimaryColor: '#2ecc71', aiSecondaryColor: '#1e8e3e', mermaidUrl: '' }
      })
    })
  );
}

/** 构造 SSE 响应体 */
function sseBody(events: Array<Record<string, unknown>>) {
  return events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('');
}

test.describe('AI 助手', () => {
  test('AISwitch 关闭时不渲染悬浮球', async ({ page }) => {
    await mockAiEnabled(page, false);

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    await expect(page.locator('.ai-assistant__trigger')).toHaveCount(0);
  });

  test('开启时显示悬浮球并可打开对话面板', async ({ page }) => {
    await mockAiEnabled(page);

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });

    const trigger = page.locator('.ai-assistant__trigger');
    await expect(trigger).toBeVisible({ timeout: 20_000 });

    // 配色由 GetAiConfig 注入 CSS 变量
    const primary = await trigger.evaluate(el => getComputedStyle(el).getPropertyValue('--ai-primary').trim());
    expect(primary).toBe('#2ecc71');

    await trigger.click();
    const panel = page.locator('.ai-assistant__panel');
    await expect(panel).toBeVisible({ timeout: 10_000 });
    await expect(panel.locator('textarea').first()).toBeVisible();
    await expect(panel.locator('.ai-assistant__prompts .el-button').first()).toBeVisible();

    // 关闭按钮收起面板
    await panel.locator('.ai-assistant__header .el-button').last().click();
    await expect(panel).toBeHidden({ timeout: 10_000 });
  });

  test('AI 回复按增量逐段渲染（流式输出）', async ({ page }) => {
    await mockAiEnabled(page);

    // 用真实 ReadableStream 模拟分段 SSE：验证组件是否按增量刷新，而不是等流结束一次性显示
    await page.addInitScript(() => {
      const original = window.fetch;
      window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!url.includes('/Ai/AiChat')) return original(input, init);

        const encoder = new TextEncoder();
        let controller: ReadableStreamDefaultController<Uint8Array>;
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            controller = c;
          }
        });
        const send = (content: string) =>
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content_delta', content })}\n\n`));
        setTimeout(() => send('# 第一段\n\n正在分析'), 200);
        setTimeout(() => send('\n\n## 第二段\n\n分析完成'), 1800);
        setTimeout(() => controller.close(), 2200);

        return Promise.resolve(
          new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
        );
      };
    });

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await openAiPanel(page);

    await page.locator('.ai-assistant__panel textarea').first().fill('分析当前列表数据');
    await page.locator('.ai-assistant__send').click();

    const bubble = page.locator('.ai-message--assistant .ai-message__bubble').last();
    await expect(bubble).toContainText('第一段', { timeout: 6_000 });
    await expect(bubble).not.toContainText('第二段');
    await expect(bubble).toContainText('第二段', { timeout: 10_000 });
  });

  test('AI 回复的 Markdown 正常渲染且过滤 XSS', async ({ page }) => {
    await mockAiEnabled(page);

    const markdown = [
      '# 分析结果',
      '',
      '当前共有 **2** 条记录。',
      '',
      '| 名称 | 值 |',
      '|---|---|',
      '| 维度 | 123 |',
      '',
      '```js',
      'console.log(1)',
      '```',
      '',
      '<script>window.__aiXss = 1</script>',
      '<img src=x onerror="window.__aiXss = 2">'
    ].join('\n');

    await page.route('**/Ai/AiChat', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody([
          { type: 'content_delta', content: markdown },
          { type: 'message_done' }
        ])
      });
    });

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await openAiPanel(page);

    await page.locator('.ai-assistant__panel textarea').first().fill('给我一个表格');
    await page.locator('.ai-assistant__send').click();

    const bubble = page.locator('.ai-message--assistant .ai-message__bubble').last();
    await expect(bubble.locator('h1')).toHaveText('分析结果', { timeout: 10_000 });
    await expect(bubble.locator('strong')).toHaveText('2');
    await expect(bubble.locator('table th').first()).toHaveText('名称');
    await expect(bubble.locator('pre code')).toContainText('console.log(1)');

    // XSS 过滤：脚本与事件属性都不应进入 DOM
    await expect(bubble.locator('script')).toHaveCount(0);
    await expect(bubble.locator('img[onerror]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __aiXss?: number }).__aiXss)).toBeUndefined();

    // 消息气泡不能继承根容器的 fixed 定位而铺满全屏
    const panelBox = await page.locator('.ai-assistant__panel').boundingBox();
    const bubbleBox = await bubble.boundingBox();
    expect(panelBox && bubbleBox).toBeTruthy();
    expect(bubbleBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
    expect(bubbleBox!.width).toBeLessThanOrEqual(panelBox!.width + 1);
  });

  test('run_js 事件在浏览器执行并把结果回传后端', async ({ page }) => {
    await mockAiEnabled(page);

    await page.route('**/Ai/AiChat', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody([
          {
            type: 'run_js',
            checkpointId: 'cp-e2e',
            script: 'return document.querySelector(".workbench") ? "ok" : "missing";'
          }
        ])
      });
    });

    const operation = page.waitForRequest(
      request => request.url().includes('/Ai/OperationResult') && request.method() === 'POST',
      { timeout: 15_000 }
    );

    await page.goto('/workbench');
    await expect(page.locator('.workbench')).toBeVisible({ timeout: 60_000 });
    await openAiPanel(page);

    await page.locator('.ai-assistant__panel textarea').first().fill('检查页面');
    await page.locator('.ai-assistant__send').click();

    const request = await operation;
    const body = request.postDataJSON() as { checkpointId: string; result: string };
    expect(body.checkpointId).toBe('cp-e2e');

    const result = JSON.parse(body.result) as { ok: boolean; value: string };
    expect(result.ok).toBe(true);
    expect(JSON.parse(result.value)).toBe('ok');
  });

  test('fill_form 工具结果预填当前打开的表单', async ({ page }) => {
    await mockAiEnabled(page);

    await page.route('**/Ai/AiChat', async route => {
      const result = JSON.stringify({ kind: 'fill_form', values: { Name: 'AI_PREFILL' } });
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody([
          { type: 'tool_call_start', toolCallId: 'tc-fill', name: 'fill_form', arguments: '{}' },
          { type: 'tool_call_done', toolCallId: 'tc-fill', result },
          { type: 'content_delta', content: '已为你预填表单。' },
          { type: 'message_done' }
        ])
      });
    });

    await page.goto('/Admin/User');
    await expect(page.locator('.entity-list')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: '新增' }).click();
    const dialog = page.locator('.el-dialog:visible');
    await expect(dialog.locator('.entity-form')).toBeVisible({ timeout: 20_000 });

    const nameInput = dialog.locator('.el-form-item').filter({ hasText: '名称' }).locator('input').first();
    await expect(nameInput).toBeVisible();

    await openAiPanel(page);
    await page.locator('.ai-assistant__panel textarea').first().fill('帮我填写表单');
    await page.locator('.ai-assistant__send').click();

    await expect(nameInput).toHaveValue('AI_PREFILL', { timeout: 10_000 });
    await expect(page.locator('.ai-tool--done')).toContainText('fill_form');

    // 关掉表单，避免影响后续用例（先收起 AI 面板，避免遮挡弹窗底部按钮）
    await page.locator('.ai-assistant__header .el-button').last().click();
    await expect(page.locator('.ai-assistant__panel')).toBeHidden({ timeout: 10_000 });
    await dialog.locator('.el-dialog__footer .el-button').first().click();
    // 已填入内容，关闭时二次确认放弃修改
    const discard = page.locator('.el-message-box');
    if (await discard.isVisible().catch(() => false)) await discard.locator('.el-button--primary').click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
  });
});

