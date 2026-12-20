<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useNotifyStore } from '@/store/modules/notify';
import { $t } from '@/locales';
import type { NotifyItem } from '@/shared/notify';
import { NOTIFY_CATEGORY_LABELS } from '@/shared/notify';

defineOptions({ name: 'NotificationBell' });

const router = useRouter();
const notifyStore = useNotifyStore();
const visible = ref(false);
const loading = ref(false);

const unread = computed(() => notifyStore.unread);
const items = computed(() => notifyStore.recent);

function categoryText(item: NotifyItem) {
  const key = NOTIFY_CATEGORY_LABELS[item.category];
  return key ? $t(key as App.I18n.I18nKey) : item.category;
}

async function handleOpen(value: boolean) {
  visible.value = value;
  if (!value) return;
  loading.value = true;
  try {
    await notifyStore.ensureStarted();
  } finally {
    loading.value = false;
  }
}

async function openItem(item: NotifyItem) {
  await notifyStore.markRead(item);
  if (!item.link) return;
  visible.value = false;
  if (/^https?:\/\//i.test(item.link)) window.open(item.link, '_blank');
  else router.push(item.link);
}

async function readAll() {
  await notifyStore.readAll();
}

function viewAll() {
  visible.value = false;
  router.push('/notify');
}

onMounted(() => {
  // 铃铛首次渲染即加载未读数并建立实时流，不必等用户打开浮层
  void notifyStore.ensureStarted();
});
</script>

<template>
  <ElPopover
    :visible="visible"
    placement="bottom-end"
    :width="360"
    trigger="click"
    popper-class="notification-popover"
    @update:visible="handleOpen"
  >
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
        <div class="flex-y-center gap-8px">
          <ElTag v-if="notifyStore.streamStatus === 'connected'" size="small" type="success" effect="plain">
            {{ $t('page.notify.streamConnected') }}
          </ElTag>
          <ElTag v-else-if="notifyStore.streamStatus === 'fallback'" size="small" type="warning" effect="plain">
            {{ $t('page.notify.streamFallback') }}
          </ElTag>
          <ElButton v-if="unread" link type="primary" size="small" @click="readAll">
            {{ $t('page.shell.noticeReadAll') }}
          </ElButton>
        </div>
      </div>

      <div v-loading="loading" class="notice-panel__body">
        <ElEmpty v-if="!items.length" :description="$t('page.shell.noticeEmpty')" :image-size="60" />
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="notice-item"
          :class="{ 'notice-item--read': item.read }"
          :aria-label="`${item.read ? $t('page.notify.read') : $t('page.notify.unread')}：${item.title}`"
          @click="openItem(item)"
        >
          <span v-if="!item.read" class="notice-item__unread-dot" aria-hidden="true" />
          <div class="notice-item__head">
            <span class="notice-item__title">{{ item.title }}</span>
            <ElTag v-if="item.category" size="small" effect="plain">{{ categoryText(item) }}</ElTag>
          </div>
          <div v-if="item.content" class="notice-item__content">{{ item.content }}</div>
          <div class="notice-item__meta">
            <span v-if="item.createTime">{{ item.createTime }}</span>
            <span v-if="item.handled">{{ $t('page.notify.handled') }}</span>
          </div>
        </button>
      </div>

      <div class="notice-panel__footer">
        <ElButton link type="primary" @click="viewAll">{{ $t('page.shell.viewAll') }}</ElButton>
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
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notice-panel__body {
  max-height: 360px;
  overflow: auto;
}

.notice-item {
  position: relative;
  display: block;
  width: 100%;
  padding: 8px 4px 8px 14px;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.notice-item:last-child {
  border-bottom: none;
}

.notice-item:hover {
  background: var(--el-fill-color-light);
}

.notice-item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.notice-item--read {
  color: var(--el-text-color-secondary);
}

.notice-item--read .notice-item__title {
  color: var(--el-text-color-secondary);
  font-weight: 400;
}

.notice-item__unread-dot {
  position: absolute;
  top: 14px;
  left: 2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
}

.notice-item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.notice-item__title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
}

.notice-item__content {
  padding-top: 2px;
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice-item__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.notice-panel__footer {
  display: flex;
  justify-content: center;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
