<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { localStg } from '@/utils/storage';
import { $t } from '@/locales';

defineOptions({ name: 'AiAssistant' });

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

const route = useRoute();
const enabled = ref(false);
const open = ref(false);
const maximized = ref(localStorage.getItem('cube-ai-maximized') === '1');
const input = ref('');
const sending = ref(false);
const think = ref(false);
const messages = ref<ChatMessage[]>([]);
const toolText = ref('');
const bodyRef = ref<HTMLElement | null>(null);
let seq = 0;

const pageKey = computed(() => route.path.replace(/^\//, '') || '/');

const quickPrompts = computed(() => [$t('page.ai.analyze'), $t('page.ai.fillForm'), $t('page.ai.diagnose')]);

function sessionId() {
  const key = `cube-ai-session:${pageKey.value}`;
  let sid = sessionStorage.getItem(key);
  if (!sid) {
    sid = `s${Date.now()}${Math.random().toString(16).slice(2, 8)}`;
    sessionStorage.setItem(key, sid);
  }
  return sid;
}

/** 目标页面标识：/Admin/User → area=Admin, controller=User */
function pageTarget() {
  const parts = route.path.replace(/^\//, '').split('/').filter(Boolean);
  return {
    controller: parts[parts.length - 1] || '',
    area: parts.length > 1 ? parts.slice(0, -1).join('/') : ''
  };
}

function scrollBottom() {
  nextTick(() => {
    if (bodyRef.value) bodyRef.value.scrollTop = bodyRef.value.scrollHeight;
  });
}

async function loadConfig() {
  try {
    const res = await cubeApi.client.get('/Cube/GetAiConfig');
    const data = (getFieldValue(res, 'data') ?? {}) as Record<string, unknown>;
    enabled.value = Boolean(
      getFieldValue(data, 'aiSwitch') ?? getFieldValue(data, 'aISwitch') ?? getFieldValue(data, 'AISwitch')
    );
  } catch {
    enabled.value = false;
  }
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

/** 轻量 Markdown：仅转义后保留换行与代码块，避免引入额外渲染依赖 */
function renderContent(text: string) {
  return escapeHtml(text).replace(/```([\s\S]*?)```/g, (_match, code: string) => `<pre class="ai-code">${code}</pre>`);
}

function parseEvent(payload: string): Record<string, unknown> | null {
  try {
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function send() {
  const text = input.value.trim();
  if (!text || sending.value) return;

  messages.value.push({ id: ++seq, role: 'user', content: text });
  const assistant: ChatMessage = { id: ++seq, role: 'assistant', content: '' };
  messages.value.push(assistant);
  input.value = '';
  sending.value = true;
  toolText.value = '';
  scrollBottom();

  const token = localStg.get('token');
  const target = pageTarget();

  try {
    const response = await fetch('/Ai/AiChat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        area: target.area,
        controller: target.controller,
        sessionId: sessionId(),
        message: text,
        think: think.value
      })
    });

    if (!response.ok) {
      assistant.content = `${$t('page.ai.failed')} (HTTP ${response.status})`;
      return;
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = await response.json();
      assistant.content = String(getFieldValue(body, 'message') ?? getFieldValue(body, 'content') ?? '');
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) return;
    const decoder = new TextDecoder();
    let buffer = '';

    const handleData = (payload: string) => {
      if (!payload || payload === '[DONE]') return;
      const json = parseEvent(payload);
      if (!json) {
        assistant.content += payload;
        scrollBottom();
        return;
      }
      const type = String(json.type ?? '');
      if (type === 'content_delta') {
        assistant.content += String(json.content ?? json.delta ?? json.text ?? '');
      } else if (type === 'tool_call_start') {
        toolText.value = `${$t('page.ai.tool')} ${String(json.name ?? json.tool ?? '')}`;
      } else if (type === 'tool_call_done') {
        toolText.value = '';
      } else if (type === 'error') {
        assistant.content += `\n${String(json.message ?? $t('page.ai.failed'))}`;
      } else if (type === 'run_js') {
        toolText.value = $t('page.ai.browserTool');
      }
      scrollBottom();
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data:')) handleData(line.slice(5).trim());
      }
    }
    if (buffer.startsWith('data:')) handleData(buffer.slice(5).trim());
  } catch (error) {
    assistant.content = error instanceof Error ? error.message : String(error);
  } finally {
    sending.value = false;
    toolText.value = '';
    scrollBottom();
  }
}

function clearSession() {
  messages.value = [];
  sessionStorage.removeItem(`cube-ai-session:${pageKey.value}`);
}

function toggleMaximize() {
  maximized.value = !maximized.value;
  localStorage.setItem('cube-ai-maximized', maximized.value ? '1' : '0');
}

function usePrompt(prompt: string) {
  input.value = prompt;
  void send();
}

function onKeydown(event: Event | KeyboardEvent) {
  if (!(event instanceof KeyboardEvent)) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    void send();
  }
}

onMounted(loadConfig);
</script>

<template>
  <div v-if="enabled" class="ai-assistant">
    <button class="ai-assistant__trigger" :aria-label="$t('page.ai.title')" @click="open = !open">
      <SvgIcon :icon="open ? 'mdi:close' : 'mdi:robot-outline'" class="text-24px" />
    </button>

    <div v-if="open" class="ai-assistant__panel" :class="{ 'ai-assistant__panel--max': maximized }">
      <div class="ai-assistant__header">
        <span class="font-600">{{ $t('page.ai.title') }}</span>
        <div class="flex items-center gap-4px">
          <ElCheckbox v-model="think" size="small">{{ $t('page.ai.think') }}</ElCheckbox>
          <ElButton link :title="$t('page.ai.maximize')" @click="toggleMaximize">
            <SvgIcon :icon="maximized ? 'mdi:arrow-collapse' : 'mdi:arrow-expand'" />
          </ElButton>
          <ElButton link :title="$t('page.ai.clear')" @click="clearSession">
            <SvgIcon icon="mdi:delete-outline" />
          </ElButton>
        </div>
      </div>

      <div ref="bodyRef" class="ai-assistant__body">
        <ElEmpty v-if="!messages.length" :description="$t('page.ai.empty')" :image-size="60" />
        <div v-for="message in messages" :key="message.id" class="ai-message" :class="`ai-message--${message.role}`">
          <div
            class="ai-message__bubble"
            v-html="renderContent(message.content || (message.role === 'assistant' && sending ? '…' : ''))"
          />
        </div>
        <div v-if="toolText" class="ai-tool">{{ toolText }}</div>
      </div>

      <div v-if="!messages.length" class="ai-assistant__prompts">
        <ElButton v-for="prompt in quickPrompts" :key="prompt" size="small" round @click="usePrompt(prompt)">
          {{ prompt }}
        </ElButton>
      </div>

      <div class="ai-assistant__input">
        <ElInput
          v-model="input"
          type="textarea"
          :rows="2"
          resize="none"
          :placeholder="$t('page.ai.placeholder')"
          @keydown="onKeydown"
        />
        <ElButton type="primary" :loading="sending" :disabled="!input.trim()" @click="send">
          <SvgIcon icon="mdi:send" />
        </ElButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-assistant__trigger {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: none;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(135deg, var(--el-color-primary), var(--el-color-primary-light-3));
  box-shadow: 0 6px 18px rgb(0 0 0 / 20%);
  cursor: pointer;
}

.ai-assistant__panel {
  position: fixed;
  right: 24px;
  bottom: 88px;
  z-index: 1999;
  display: flex;
  flex-direction: column;
  width: 400px;
  height: 540px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 10px 30px rgb(0 0 0 / 18%);
}

.ai-assistant__panel--max {
  top: 24px;
  bottom: 88px;
  width: min(760px, calc(100vw - 48px));
  height: auto;
}

.ai-assistant__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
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
  max-width: 86%;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.ai-message--user .ai-message__bubble {
  color: #fff;
  background: var(--el-color-primary);
}

.ai-message__bubble :deep(.ai-code) {
  overflow: auto;
  padding: 8px;
  border-radius: 6px;
  background: var(--el-fill-color-dark);
}

.ai-tool {
  padding: 4px 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.ai-assistant__prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 12px 8px;
}

.ai-assistant__input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
