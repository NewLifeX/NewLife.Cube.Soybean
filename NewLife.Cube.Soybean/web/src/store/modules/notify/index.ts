import { computed, onScopeDispose, ref } from 'vue';
import { defineStore } from 'pinia';
import { cubeApi } from '@/api/cube';
import {
  createNotifyStream,
  normalizeNotifyItem,
  normalizeNotifyList,
  parseUnreadCount,
  type NotifyItem,
  type NotifyStreamHandle
} from '@/shared/notify';
import { getFieldValue } from '@/shared/field-lookup';
import { SetupStoreId } from '@/enum';

/** 轮询间隔：SSE 不可用时兜底 */
const POLL_INTERVAL = 60_000;

/**
 * 站内信状态（铃铛与消息中心共用）
 *
 * 未读数以 `/Notify/Count` 为准；`/Cube/Notice/*` 只作为旧后端兼容回退。
 */
export const useNotifyStore = defineStore(SetupStoreId.Notify, () => {
  const unread = ref(0);
  const recent = ref<NotifyItem[]>([]);
  const loading = ref(false);
  const available = ref(true);
  const streamStatus = ref<'idle' | 'connecting' | 'connected' | 'fallback'>('idle');

  let stream: NotifyStreamHandle | null = null;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  let loaded = false;

  /** 最近一条编号，用于 SSE 断线续传 */
  const lastId = computed(() => recent.value[0]?.id ?? '');

  /** 兼容旧后端的铃铛数据（/Cube/Notice/Unread） */
  function normalizeLegacy(payload: unknown): NotifyItem[] {
    const data = getFieldValue(payload, 'data') ?? payload;
    const list = Array.isArray(data) ? data : [];
    return list.map(raw =>
      normalizeNotifyItem({
        ...(raw as Record<string, unknown>),
        title: getFieldValue(raw, 'title') ?? getFieldValue(raw, 'subject'),
        content: getFieldValue(raw, 'content') ?? getFieldValue(raw, 'message')
      })
    );
  }

  async function loadCount() {
    if (!available.value) return;
    try {
      const res = await cubeApi.client.get('/Notify/Count');
      unread.value = parseUnreadCount(res);
    } catch {
      unread.value = recent.value.filter(item => !item.read).length;
    }
  }

  async function loadRecent(size = 6) {
    if (!available.value) return [];
    loading.value = true;
    try {
      const res = await cubeApi.client.get('/Notify/Recent', { params: { size } });
      recent.value = normalizeNotifyList(res);
      unread.value = Math.max(unread.value, recent.value.filter(item => !item.read).length);
      loaded = true;
      return recent.value;
    } catch {
      // /Notify 不存在时回退旧端点，避免整块铃铛不可用
      try {
        const res = await cubeApi.client.get('/Cube/Notice/Unread');
        recent.value = normalizeLegacy(res);
        unread.value = recent.value.filter(item => !item.read).length;
        loaded = true;
        return recent.value;
      } catch {
        available.value = false;
        recent.value = [];
        return [];
      }
    } finally {
      loading.value = false;
    }
  }

  async function refresh() {
    await Promise.all([loadCount(), loadRecent()]);
  }

  /** 首次进入时加载并建立实时流 */
  async function ensureStarted() {
    if (!loaded) await refresh();
    startStream();
  }

  function startStream() {
    if (stream || !available.value) return;

    streamStatus.value = 'connecting';
    stream = createNotifyStream({
      issueTicket: async () => {
        const res = await cubeApi.client.post('/Notify/StreamTicket');
        const data = getFieldValue(res, 'data') ?? {};
        return String(getFieldValue(data, 'ticket') ?? '');
      },
      lastId: () => lastId.value,
      onItem: item => {
        recent.value = [item, ...recent.value.filter(exist => exist.id !== item.id)].slice(0, 10);
        if (!item.read) unread.value += 1;
      },
      onCount: count => {
        unread.value = count;
      },
      onStatus: status => {
        streamStatus.value = status;
        if (status === 'fallback') startPolling();
      }
    });
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_INTERVAL);
  }

  async function markRead(item: NotifyItem) {
    if (item.read) return true;
    try {
      await cubeApi.client.post('/Notify/Read', { id: item.id, channel: 'InApp' });
      item.read = true;
      unread.value = Math.max(0, unread.value - 1);
      return true;
    } catch {
      // 旧后端兼容
      try {
        await cubeApi.client.post('/Cube/Notice/Read', null, { params: { id: item.id } });
        item.read = true;
        unread.value = Math.max(0, unread.value - 1);
        return true;
      } catch {
        return false;
      }
    }
  }

  async function readAll() {
    try {
      await cubeApi.client.post('/Notify/ReadAll');
    } catch {
      try {
        await cubeApi.client.post('/Cube/Notice/ReadAll');
      } catch {
        return false;
      }
    }
    // 团队共享消息不能由「全部已读」一并标记，后端只处理个人消息；重新拉取以服务端为准
    recent.value = recent.value.map(item => (item.shared ? item : { ...item, read: true }));
    await refresh();
    return true;
  }

  /** 登出时复位，避免串号 */
  function reset() {
    unread.value = 0;
    recent.value = [];
    available.value = true;
    loaded = false;
    streamStatus.value = 'idle';
    stream?.close();
    stream = null;
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = undefined;
  }

  onScopeDispose(() => {
    if (pollTimer) clearInterval(pollTimer);
  });

  return {
    unread,
    recent,
    loading,
    available,
    streamStatus,
    ensureStarted,
    refresh,
    markRead,
    readAll,
    reset
  };
});
