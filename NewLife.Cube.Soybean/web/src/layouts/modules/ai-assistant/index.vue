<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { cubeApi } from '@/api/cube';
import { resolveAiPageContext } from '@/shared/ai-context';
import { applyAiFillValues } from '@/shared/ai-fill';
import { escapeHtml, renderMarkdown, renderMermaidBlocks } from '@/shared/ai-markdown';
import { getFieldValue } from '@/shared/field-lookup';
import { localStg } from '@/utils/storage';
import { $t } from '@/locales';

defineOptions({ name: 'AiAssistant' });

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text?: string;
  html: string;
}

interface ToolCard {
  id: string;
  name: string;
  status: 'start' | 'done' | 'error';
}

const route = useRoute();
const enabled = ref(false);
const open = ref(false);
const maximized = ref(localStorage.getItem('cube-ai-maximized') === '1');
const primaryColor = ref('#2ecc71');
const secondaryColor = ref('#1e8e3e');
const mermaidUrl = ref('');
const input = ref('');
const sending = ref(false);
const think = ref(false);
const messages = ref<ChatMessage[]>([]);
const toolCards = ref<ToolCard[]>([]);
const bodyRef = ref<HTMLElement | null>(null);
let seq = 0;

/** 页面标识：会话按页面隔离，不同页面互不串话 */
const pageKey = computed(() => route.path || '/');
const pageContext = computed(() => resolveAiPageContext(route.path, route.query as Record<string, unknown>));
const aiStyle = computed(() => ({ '--ai-primary': primaryColor.value, '--ai-secondary': secondaryColor.value }));

/** 快捷指令按页面形态裁剪：表单页不分析列表，详情页不填表 */
const quickPrompts = computed(() => {
  const prompts: string[] = [];
  if (pageContext.value.page !== 'form') prompts.push($t('page.ai.analyze'));
  if (pageContext.value.page !== 'detail') prompts.push($t('page.ai.fillForm'));
  prompts.push($t('page.ai.diagnose'));
  return prompts;
});

/** 当前页面的 AI 会话编号（sessionStorage 按标签页 × 页面隔离） */
function sessionId() {
  const key = `cube-ai-session:${pageKey.value}`;
  let sid = sessionStorage.getItem(key);
  if (!sid) {
    sid = `s${Date.now()}${Math.random().toString(16).slice(2, 8)}`;
    sessionStorage.setItem(key, sid);
  }
  return sid;
}

/** 应用内资源地址：兼容部署在子目录（VITE_BASE_URL）的场景 */
function assetUrl(path: string) {
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return `${base}${path}`;
}

/** AI 端点请求头：令牌 + 当前语言，与统一请求库同口径 */
function buildHeaders(json = false) {
  const headers: Record<string, string> = { 'Accept-Language': localStg.get('lang') || 'zh-CN' };
  const token = localStg.get('token');
  if (token) headers.Authorization = `bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

function scrollBottom() {
  nextTick(() => {
    if (bodyRef.value) bodyRef.value.scrollTop = bodyRef.value.scrollHeight;
  });
}

/** 解析 SSE data 行，兼容 data: {...} 与 data:{...} */
function parseEvent(payload: string): Record<string, unknown> | null {
  try {
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function appendUser(text: string) {
  seq += 1;
  messages.value.push({ id: seq, role: 'user', text, html: escapeHtml(text) });
  scrollBottom();
}

function appendAssistant() {
  seq += 1;
  messages.value.push({ id: seq, role: 'assistant', html: '' });
  scrollBottom();
  // 返回响应式代理：直接返回 push 进去的原始对象，后续赋值不会触发视图更新（流式输出失效）
  return messages.value[messages.value.length - 1];
}

/** 序列化脚本执行结果，处理循环引用/函数等无法 JSON 化的值 */
function serializeResult(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'function') return '[Function]';
  if (typeof value === 'symbol' || typeof value === 'bigint') return String(value);
  if (typeof value === 'object') {
    try {
      const text = JSON.stringify(value);
      return text === undefined ? String(value) : text;
    } catch {
      return String(value);
    }
  }
  return JSON.stringify(value);
}

/** 回传浏览器操作结果，完成等待中的 run_js 工具调用 */
async function postOperationResult(checkpointId: string, result: string) {
  try {
    await fetch(assetUrl('/Ai/OperationResult'), {
      method: 'POST',
      headers: buildHeaders(true),
      body: JSON.stringify({ checkpointId, result })
    });
  } catch {
    // 回传失败忽略，后端会超时自动失败
  }
}

/** 执行后端下发的 run_js 脚本并回传结果（与 MVC / Vue 版一致） */
async function handleRunJs(json: Record<string, unknown>) {
  const checkpointId = String(json.checkpointId ?? '');
  const script = String(json.script ?? '');
  if (!checkpointId || !script) return;

  let result: string;
  try {
    // eslint-disable-next-line no-new-func
    const value = new Function(script)();
    result = JSON.stringify({ ok: true, value: serializeResult(value) });
  } catch (error) {
    result = JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
  // 结果过大时截断，避免请求体膨胀
  if (result.length > 8192) result = result.substring(0, 8192);

  await postOperationResult(checkpointId, result);
}

/** 处理工具事件；tool_call_done 不带 name，需从 start 事件按 toolCallId 还原 */
function handleTool(status: ToolCard['status'], json: Record<string, unknown>) {
  const id = String(json.toolCallId ?? '');
  const name = String(json.name ?? '');
  let card = toolCards.value.find(item => item.id === id);
  if (!card) {
    seq += 1;
    card = { id: id || `tool-${seq}`, name, status };
    toolCards.value.push(card);
  }
  if (name) card.name = name;
  card.status = status;

  // fill_form 完成 → 应用到当前打开的表单
  if (status === 'done' && card.name === 'fill_form') {
    try {
      const data = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
      const values = (data as { values?: Record<string, unknown> } | null)?.values;
      if (values) {
        const names = Object.keys(values);
        if (applyAiFillValues(values)) {
          ElMessage.success($t('page.ai.prefilled', { total: names.length, names: names.join(', ') }));
        } else {
          ElMessage.warning($t('page.ai.fillUnavailable'));
        }
      }
    } catch {
      // 结果解析失败忽略
    }
  }
  scrollBottom();
}

interface StreamState {
  /** 已累计的 Markdown 原文 */
  full: string;
  /** 当前助手消息（响应式代理） */
  assistant: ChatMessage;
}

/** 处理单条 SSE data 事件 */
function handleStreamEvent(payload: string, state: StreamState) {
  const raw = payload.trim();
  if (!raw || raw === '[DONE]') return;

  const json = parseEvent(raw);
  if (!json) {
    state.full += raw;
    state.assistant.html = renderMarkdown(state.full);
    scrollBottom();
    return;
  }

  switch (String(json.type ?? '')) {
    case 'content_delta':
      state.full += String(json.content ?? '');
      state.assistant.html = renderMarkdown(state.full);
      break;
    case 'tool_call_start':
      handleTool('start', json);
      break;
    case 'tool_call_done':
      handleTool('done', json);
      break;
    case 'tool_call_error':
      handleTool('error', json);
      break;
    case 'run_js':
      handleRunJs(json).catch(() => undefined);
      break;
    case 'error':
      state.full = '';
      state.assistant.html = renderMarkdown(`⚠️ ${String(json.message ?? $t('page.ai.failed'))}`);
      break;
    default:
      // message_start / message_done / thinking_delta / heartbeat 等规范事件无需处理
      break;
  }
  scrollBottom();
}

/** 读取 SSE 流并按行分发事件 */
async function readStream(reader: ReadableStreamDefaultReader<Uint8Array>, state: StreamState) {
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith('data:')) handleStreamEvent(line.slice(5), state);
    }
  }
  if (buffer.startsWith('data:')) handleStreamEvent(buffer.slice(5), state);
}

async function send() {
  const text = input.value.trim();
  if (!text || sending.value) return;

  input.value = '';
  sending.value = true;
  appendUser(text);
  const state: StreamState = { full: '', assistant: appendAssistant() };

  const context = pageContext.value;

  try {
    const response = await fetch(assetUrl('/Ai/AiChat'), {
      method: 'POST',
      headers: buildHeaders(true),
      body: JSON.stringify({
        sessionId: sessionId(),
        message: text,
        page: context.page,
        mode: context.mode,
        id: context.id,
        query: context.query,
        area: context.area,
        controller: context.controller,
        url: location.pathname,
        think: think.value
      })
    });

    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      const body = await response.text();
      if (body) {
        try {
          const data = JSON.parse(body) as Record<string, unknown>;
          message = String(getFieldValue(data, 'message') ?? getFieldValue(data, 'data') ?? message);
        } catch {
          // 非 JSON 响应体，保留 HTTP 状态码
        }
      }
      throw new Error(message);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      // 服务端校验失败（如 AISwitch 未开启）以 JSON 返回
      const body = (await response.json()) as Record<string, unknown>;
      const code = getFieldValue(body, 'code');
      const message = String(getFieldValue(body, 'message') ?? getFieldValue(body, 'data') ?? '');
      state.assistant.html = renderMarkdown(code !== undefined && Number(code) !== 0 ? `⚠️ ${message}` : message);
      return;
    }

    const reader = response.body?.getReader();
    if (reader) await readStream(reader, state);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state.assistant.html = `<span class="ai-error">⚠️ ${escapeHtml(message)}</span><br><small>${$t('page.ai.enableHint')}</small>`;
  } finally {
    // 标记仍处于“正在调用”的工具卡片为中断（服务商可能不支持函数调用）
    for (const card of toolCards.value) {
      if (card.status === 'start') {
        card.status = 'error';
        card.name += $t('page.ai.interrupted');
      }
    }
    sending.value = false;
    scrollBottom();
    // 回复结束后渲染 Mermaid 图表（流式期间保持源码展示）
    nextTick(() => renderMermaidBlocks(bodyRef.value, mermaidUrl.value));
  }
}

function clearSession() {
  messages.value = [];
  toolCards.value = [];
  sessionStorage.removeItem(`cube-ai-session:${pageKey.value}`);
}

function toggleMaximize() {
  maximized.value = !maximized.value;
  localStorage.setItem('cube-ai-maximized', maximized.value ? '1' : '0');
  scrollBottom();
}

function usePrompt(prompt: string) {
  input.value = prompt;
  send().catch(() => undefined);
}

function onKeydown(event: Event | KeyboardEvent) {
  if (!(event instanceof KeyboardEvent)) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    send().catch(() => undefined);
  }
}

/** 加载 AI 助手配置：开关控制渲染，配色与 Mermaid 地址来自服务端 */
async function loadConfig() {
  try {
    const response = await cubeApi.client.get('/Cube/GetAiConfig');
    // 兼容三种返回形态：AxiosResponse{data:body} / body{code,data} / 已解包的 payload
    const body = (getFieldValue(response, 'data') ?? response) as Record<string, unknown>;
    const data = (getFieldValue(body, 'data') ?? body) as Record<string, unknown>;
    enabled.value = Boolean(getFieldValue(data, 'AISwitch'));

    const primary = getFieldValue(data, 'AIPrimaryColor');
    const secondary = getFieldValue(data, 'AISecondaryColor');
    const mermaid = getFieldValue(data, 'MermaidUrl');
    if (primary) primaryColor.value = String(primary);
    if (secondary) secondaryColor.value = String(secondary);
    if (mermaid) mermaidUrl.value = String(mermaid);
  } catch {
    // 配置获取失败时不渲染浮窗（AISwitch 默认关闭）
    enabled.value = false;
  }
}

/** 切换页面时清空面板消息，避免不同页面的会话内容混在一起 */
watch(pageKey, () => {
  messages.value = [];
  toolCards.value = [];
});

onMounted(loadConfig);
</script>

<template>
  <div v-if="enabled" class="ai-assistant" :style="aiStyle">
    <button class="ai-assistant__trigger" :aria-label="$t('page.ai.title')" @click="open = !open">
      <SvgIcon :icon="open ? 'mdi:close' : 'mdi:robot-outline'" class="text-24px" />
    </button>

    <div v-if="open" class="ai-assistant__panel" :class="{ 'ai-assistant__panel--max': maximized }">
      <div class="ai-assistant__header">
        <span class="ai-assistant__title">
          <SvgIcon icon="mdi:robot-outline" class="text-18px" />
          {{ $t('page.ai.title') }}
        </span>
        <div class="flex items-center gap-4px">
          <ElButton link :title="maximized ? $t('page.ai.restore') : $t('page.ai.maximize')" @click="toggleMaximize">
            <SvgIcon :icon="maximized ? 'mdi:arrow-collapse' : 'mdi:arrow-expand'" />
          </ElButton>
          <ElButton link :title="$t('page.ai.clear')" @click="clearSession">
            <SvgIcon icon="mdi:delete-outline" />
          </ElButton>
          <ElButton link :title="$t('page.ai.close')" @click="open = false">
            <SvgIcon icon="mdi:close" />
          </ElButton>
        </div>
      </div>

      <div ref="bodyRef" class="ai-assistant__body">
        <ElEmpty v-if="!messages.length" :description="$t('page.ai.empty')" :image-size="60" />
        <template v-for="message in messages" :key="message.id">
          <div v-if="message.role === 'user'" class="ai-message ai-message--user">
            <div class="ai-message__bubble">{{ message.text }}</div>
          </div>
          <div v-else class="ai-message ai-message--assistant">
            <!-- eslint-disable-next-line vue/no-v-html -- renderMarkdown 已用 DOMPurify 过滤 -->
            <div class="ai-message__bubble" v-html="message.html || (sending ? '…' : '')" />
          </div>
        </template>
        <div
          v-for="card in toolCards"
          :key="card.id"
          class="ai-tool"
          :class="{ 'ai-tool--done': card.status === 'done', 'ai-tool--error': card.status === 'error' }"
        >
          <template v-if="card.status === 'start'">
            🔧 {{ $t('page.ai.toolRunning') }}
            <b>{{ card.name }}</b>
            ...
          </template>
          <template v-else-if="card.status === 'done'">
            ✅
            <b>{{ card.name }}</b>
            {{ $t('page.ai.toolDone') }}
          </template>
          <template v-else>
            ❌
            <b>{{ card.name }}</b>
            {{ $t('page.ai.toolFailed') }}
          </template>
        </div>
      </div>

      <div v-if="!messages.length" class="ai-assistant__prompts">
        <ElButton v-for="prompt in quickPrompts" :key="prompt" size="small" round @click="usePrompt(prompt)">
          {{ prompt }}
        </ElButton>
      </div>

      <div class="ai-assistant__input">
        <ElCheckbox v-model="think" size="small">{{ $t('page.ai.think') }}</ElCheckbox>
        <div class="ai-assistant__input-row">
          <ElInput
            v-model="input"
            type="textarea"
            :rows="2"
            resize="none"
            :placeholder="$t('page.ai.placeholder')"
            @keydown="onKeydown"
          />
          <ElButton
            class="ai-assistant__send"
            type="primary"
            :loading="sending"
            :disabled="!input.trim()"
            @click="send"
          >
            <SvgIcon icon="mdi:send" />
          </ElButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-assistant {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 3000;
}

.ai-assistant__trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: none;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(135deg, var(--ai-primary, #2ecc71), var(--ai-secondary, #1e8e3e));
  box-shadow: 0 6px 18px rgb(0 0 0 / 20%);
  cursor: pointer;
  transition: transform 0.2s;
}

.ai-assistant__trigger:hover {
  transform: scale(1.08);
}

.ai-assistant__panel {
  position: absolute;
  right: 0;
  bottom: 64px;
  display: flex;
  flex-direction: column;
  width: 440px;
  height: min(640px, 72vh);
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 10px 30px rgb(0 0 0 / 18%);
}

.ai-assistant__panel--max {
  position: fixed;
  top: 24px;
  right: 24px;
  bottom: 88px;
  width: min(860px, calc(100vw - 48px));
  height: auto;
}

.ai-assistant__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.ai-assistant__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.ai-assistant__body {
  flex: 1;
  overflow: auto;
  padding: 12px;
}

.ai-message {
  display: flex;
  margin-bottom: 10px;
}

.ai-message--user {
  justify-content: flex-end;
}

.ai-message__bubble {
  max-width: 88%;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  font-size: 13px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.ai-message--user .ai-message__bubble {
  color: #fff;
  background: linear-gradient(135deg, var(--ai-primary, #2ecc71), var(--ai-secondary, #1e8e3e));
}

.ai-message__bubble :deep(p) {
  margin: 0 0 8px;
}

.ai-message__bubble :deep(p:last-child) {
  margin-bottom: 0;
}

.ai-message__bubble :deep(h1),
.ai-message__bubble :deep(h2),
.ai-message__bubble :deep(h3),
.ai-message__bubble :deep(h4) {
  margin: 10px 0 6px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
}

.ai-message__bubble :deep(ul),
.ai-message__bubble :deep(ol) {
  margin: 4px 0;
  padding-left: 20px;
}

.ai-message__bubble :deep(blockquote) {
  margin: 6px 0;
  padding: 4px 10px;
  border-left: 3px solid var(--el-border-color);
  color: var(--el-text-color-secondary);
}

.ai-message__bubble :deep(a) {
  color: var(--el-color-primary);
  text-decoration: underline;
}

.ai-message__bubble :deep(code) {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--el-fill-color-dark);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
}

.ai-message__bubble :deep(pre) {
  overflow: auto;
  margin: 8px 0;
  padding: 8px;
  border-radius: 6px;
  background: var(--el-fill-color-dark);
}

.ai-message__bubble :deep(pre code) {
  padding: 0;
  background: transparent;
}

.ai-message__bubble :deep(table) {
  display: block;
  overflow: auto;
  margin: 8px 0;
  border-collapse: collapse;
  font-size: 12px;
}

.ai-message__bubble :deep(th),
.ai-message__bubble :deep(td) {
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  text-align: left;
}

.ai-message__bubble :deep(th) {
  background: var(--el-fill-color-light);
}

.ai-message__bubble :deep(.ai-mermaid) {
  overflow: auto;
  margin: 8px 0;
}

.ai-message__bubble :deep(.ai-mermaid svg) {
  max-width: 100%;
  height: auto;
}

.ai-error {
  color: var(--el-color-danger);
}

.ai-tool {
  padding: 4px 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.ai-tool--done {
  color: var(--el-color-success);
}

.ai-tool--error {
  color: var(--el-color-danger);
}

.ai-assistant__prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 12px 8px;
}

.ai-assistant__input {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.ai-assistant__input-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
</style>
