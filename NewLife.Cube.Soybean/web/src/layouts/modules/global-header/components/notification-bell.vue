<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';

defineOptions({ name: 'NotificationBell' });

interface NoticeItem {
  id: string | number;
  title: string;
  content?: string;
  time?: string;
  url?: string;
  read?: boolean;
}

const router = useRouter();
const visible = ref(false);
const loading = ref(false);
const loaded = ref(false);
const available = ref(true);
const items = ref<NoticeItem[]>([]);

const unread = computed(() => items.value.filter(item => !item.read).length);

let pollTimer: ReturnType<typeof setInterval> | undefined;

function normalize(payload: unknown): NoticeItem[] {
  const data = getFieldValue(payload, 'data') ?? payload;
  const list = Array.isArray(data)
    ? data
    : Array.isArray(getFieldValue(data, 'items'))
      ? (getFieldValue(data, 'items') as unknown[])
      : [];
  return list.map(raw => ({
    id: String(getFieldValue(raw, 'id') ?? ''),
    title: String(getFieldValue(raw, 'title') ?? getFieldValue(raw, 'subject') ?? ''),
    content: String(getFieldValue(raw, 'content') ?? getFieldValue(raw, 'message') ?? ''),
    time: String(getFieldValue(raw, 'createTime') ?? getFieldValue(raw, 'time') ?? ''),
    url: String(getFieldValue(raw, 'url') ?? ''),
    read: Boolean(getFieldValue(raw, 'read') ?? getFieldValue(raw, 'isRead') ?? false)
  }));
}

async function load() {
  if (!available.value) return;
  loading.value = true;
  try {
    const res = await cubeApi.client.get('/Cube/Notice/Unread');
    items.value = normalize(res);
    loaded.value = true;
    startPolling();
  } catch {
    // 端点未实现时静默降级，避免每页一个 404 污染控制台
    available.value = false;
    items.value = [];
  } finally {
    loading.value = false;
  }
}

function startPolling() {
  if (pollTimer || !available.value) return;
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') void load();
  }, 60_000);
}

async function markRead(item: NoticeItem) {
  try {
    await cubeApi.client.post('/Cube/Notice/Read', null, { params: { id: item.id } });
    item.read = true;
  } catch {
    // 标记失败不阻断跳转
  }
  if (item.url) {
    visible.value = false;
    router.push(item.url);
  }
}

async function readAll() {
  try {
    await cubeApi.client.post('/Cube/Notice/ReadAll');
    items.value = items.value.map(item => ({ ...item, read: true }));
  } catch {
    // 请求层已提示
  }
}

function handleOpen(value: boolean) {
  visible.value = value;
  if (value && !loaded.value) void load();
}

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<template>
  <ElPopover :visible="visible" placement="bottom-end" :width="340" trigger="click" @update:visible="handleOpen">
    <template #reference>
      <ElBadge :value="unread" :hidden="unread === 0" :max="99">
        <ElButton text class="notification-bell" :aria-label="$t('page.shell.notice')">
          <SvgIcon icon="mdi:bell-outline" class="text-20px" />
        </ElButton>
      </ElBadge>
    </template>

    <div class="notice-panel">
      <div class="notice-panel__header">
        <span class="font-600">{{ $t('page.shell.notice') }}</span>
        <ElButton v-if="unread" link type="primary" size="small" @click="readAll">
          {{ $t('page.shell.noticeReadAll') }}
        </ElButton>
      </div>

      <div v-loading="loading" class="notice-panel__body">
        <ElEmpty v-if="!items.length" :description="$t('page.shell.noticeEmpty')" :image-size="60" />
        <div
          v-for="item in items"
          :key="item.id"
          class="notice-item"
          :class="{ 'notice-item--read': item.read }"
          @click="markRead(item)"
        >
          <div class="notice-item__title">{{ item.title }}</div>
          <div v-if="item.content" class="notice-item__content">{{ item.content }}</div>
          <div v-if="item.time" class="notice-item__time">{{ item.time }}</div>
        </div>
      </div>
    </div>
  </ElPopover>
</template>

<style scoped>
.notification-bell {
  padding: 4px;
}

.notice-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notice-panel__body {
  max-height: 360px;
  overflow: auto;
}

.notice-item {
  padding: 8px 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
}

.notice-item:last-child {
  border-bottom: none;
}

.notice-item:hover {
  background: var(--el-fill-color-light);
}

.notice-item--read {
  opacity: 0.6;
}

.notice-item__title {
  font-size: 13px;
  font-weight: 500;
}

.notice-item__content {
  padding-top: 2px;
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.notice-item__time {
  padding-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}
</style>
