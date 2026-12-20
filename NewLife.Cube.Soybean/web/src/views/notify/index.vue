<template>
  <div class="notify-page">
    <header class="notify-head">
      <div class="notify-head__main">
        <span class="notify-head__icon"><SvgIcon icon="mdi:bell-outline" /></span>
        <div>
          <h2 class="notify-head__title">{{ $t('page.notify.title') }}</h2>
          <p class="notify-head__sub">
            {{ $t('page.notify.total', { count: total }) }} · {{ $t('page.notify.unread') }} {{ notifyStore.unread }}
            <ElTag size="small" :type="notifyStore.streamStatus === 'connected' ? 'success' : 'info'" effect="plain">
              {{ streamText }}
            </ElTag>
          </p>
        </div>
      </div>
      <div class="notify-head__actions">
        <ElButton :loading="loading" @click="refreshAll">{{ $t('common.refresh') }}</ElButton>
        <ElButton :disabled="notifyStore.unread === 0" @click="markAllRead">{{ $t('page.notify.markAllRead') }}</ElButton>
        <ElButton type="primary" @click="openPreferences">{{ $t('page.notify.preferences') }}</ElButton>
      </div>
    </header>

    <div class="notify-grid" :class="{ 'is-mobile-detail': isNarrow && !!detail }">
      <aside class="notify-pane notify-cats">
        <div class="notify-pane__hd">{{ $t('page.notify.category') }}</div>
        <nav class="notify-cat-list" :aria-label="$t('page.notify.category')">
          <button
            v-for="item in categories"
            :key="item.value || 'all'"
            type="button"
            class="notify-cat"
            :class="{ 'is-active': category === item.value }"
            @click="selectCategory(item.value)"
          >
            <span class="notify-cat__label">{{ item.label }}</span>
            <span class="notify-cat__count" :class="{ 'is-zero': !item.unread }">{{ item.unread > 99 ? '99+' : item.unread }}</span>
          </button>
        </nav>
        <div class="notify-cats__footer">
          <ElButton size="small" class="w-full" @click="openPreferences">{{ $t('page.notify.preferences') }}</ElButton>
          <ElButton size="small" class="w-full" @click="openDevice">{{ $t('page.notify.device') }}</ElButton>
        </div>
      </aside>

      <section class="notify-pane notify-list-pane">
        <div class="notify-list-hd">
          <div class="notify-list-hd__top">
            <div>
              <div class="notify-list-hd__title">{{ currentCategoryLabel }}</div>
              <div class="notify-list-hd__sub">{{ $t('page.notify.total', { count: total }) }}</div>
            </div>
            <ElTag size="small" :type="notifyStore.streamStatus === 'connected' ? 'success' : 'info'" effect="plain">
              {{ streamText }}
            </ElTag>
          </div>

          <ElForm inline class="notify-filters" @submit.prevent="load">
            <div class="notify-filters__row">
              <ElFormItem :label="$t('page.notify.keyword')">
                <ElInput v-model="keyword" clearable :placeholder="$t('page.notify.keyword')" class="notify-filter__key" @keyup.enter="load" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notify.readState')">
                <ElSelect v-model="readState" clearable class="w-110px" :placeholder="$t('page.notify.all')">
                  <ElOption :label="$t('page.notify.unreadOnly')" value="false" />
                  <ElOption :label="$t('page.notify.readOnly')" value="true" />
                </ElSelect>
              </ElFormItem>
            </div>
            <div class="notify-filters__row">
              <ElFormItem :label="$t('page.notify.start')">
                <ElDatePicker
                  v-model="dateRange"
                  type="datetimerange"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  :start-placeholder="$t('page.notify.start')"
                  :end-placeholder="$t('page.notify.end')"
                  class="notify-filter__range"
                />
              </ElFormItem>
              <ElFormItem>
                <ElButton type="primary" @click="load">{{ $t('page.notify.query') }}</ElButton>
                <ElButton @click="resetFilters">{{ $t('page.notify.reset') }}</ElButton>
              </ElFormItem>
            </div>
          </ElForm>

          <ElAlert v-if="loadError" type="error" :closable="false" show-icon class="notify-error">
            <div class="notify-error__row">
              <span>{{ loadError }}</span>
              <ElButton link type="primary" @click="load">{{ $t('page.list.retry') }}</ElButton>
            </div>
          </ElAlert>
        </div>

        <div v-loading="loading" class="notify-list">
          <ElEmpty v-if="!items.length && !loading" :description="$t('page.notify.empty')" :image-size="90" />
          <article
            v-for="item in items"
            :key="item.id"
            class="notify-item"
            :class="{ 'notify-item--unread': !item.read, 'notify-item--active': detail?.id === item.id }"
            role="button"
            tabindex="0"
            @click="openDetail(item)"
            @keydown.enter.prevent="openDetail(item)"
          >
            <span class="notify-item__dot" :class="{ 'notify-item__dot--read': item.read }" />
            <div class="notify-item__main">
              <div class="notify-item__title">
                <span class="truncate">{{ item.title }}</span>
                <ElTag v-if="item.category" size="small" effect="plain">{{ categoryText(item) }}</ElTag>
                <ElTag v-if="item.shared" size="small" type="info" effect="plain">{{ $t('page.notify.shared') }}</ElTag>
                <ElTag v-if="item.handled" size="small" type="success" effect="plain">{{ $t('page.notify.handled') }}</ElTag>
              </div>
              <p class="notify-item__content">{{ item.content }}</p>
              <div class="notify-item__meta">
                <span>{{ item.createTime }}</span>
                <span v-if="item.read">{{ $t('page.notify.read') }}</span>
              </div>
            </div>
            <div class="notify-item__actions" @click.stop>
              <ElButton v-if="!item.read" link type="primary" @click="markRead(item)">{{ $t('page.notify.markRead') }}</ElButton>
              <ElButton link type="primary" @click="openHandle(item)">{{ $t('page.notify.handle') }}</ElButton>
              <ElButton v-if="canDeleteNotify(item)" link type="danger" @click="remove(item)">{{ $t('page.notify.delete') }}</ElButton>
            </div>
          </article>
        </div>

        <div class="notify-list-ft">
          <span class="notify-list-ft__total">{{ $t('page.notify.total', { count: total }) }}</span>
          <ElPagination
            v-model:current-page="pageIndex"
            v-model:page-size="pageSize"
            background
            :page-sizes="[10, 20, 50]"
            :total="total"
            layout="sizes, prev, pager, next"
            @current-change="load"
            @size-change="load"
          />
        </div>
      </section>

      <aside class="notify-pane notify-detail-pane">
        <div class="notify-detail-hd">
          <ElButton v-if="isNarrow" link type="primary" @click="detail = null">← {{ $t('page.notify.back') }}</ElButton>
          <span class="notify-detail-hd__title">{{ $t('page.notify.detail') }}</span>
        </div>
        <div v-loading="detailLoading" class="notify-detail-body">
          <ElEmpty v-if="!detail" :description="$t('page.notify.selectHint')" :image-size="80" />
          <template v-else>
            <ElAlert v-if="detailError" type="error" :closable="false" show-icon class="mb-12px">
              <div class="notify-error__row">
                <span>{{ detailError }}</span>
                <ElButton link type="primary" @click="openDetail(detail)">{{ $t('page.list.retry') }}</ElButton>
              </div>
            </ElAlert>
            <h3 class="notify-detail-title">{{ detail.title }}</h3>
            <div class="notify-detail-meta">
              <ElTag v-if="detail.category" size="small" effect="plain">{{ categoryText(detail) }}</ElTag>
              <ElTag v-if="detail.level" size="small" type="info" effect="plain">{{ detail.level }}</ElTag>
              <ElTag v-if="detail.handled" size="small" type="success" effect="plain">{{ $t('page.notify.handled') }}</ElTag>
              <span>{{ detail.createTime }}</span>
              <span v-if="detail.read">{{ $t('page.notify.read') }}</span>
            </div>
            <div class="notify-detail-divider" />
            <div v-if="renderedContent" class="notify-md" v-html="renderedContent" />
            <div v-else class="notify-detail-empty-text">{{ $t('page.notify.noContent') }}</div>
            <ElDescriptions v-if="detail.bizId || (detail.handled && detail.handledTime)" :column="1" border class="notify-detail-info">
              <ElDescriptionsItem v-if="detail.bizId" :label="$t('page.notificationSend.bizId')">{{ detail.bizId }}</ElDescriptionsItem>
              <ElDescriptionsItem v-if="detail.handled && detail.handledTime" :label="$t('page.notify.handle')">{{ detail.handledTime }}</ElDescriptionsItem>
            </ElDescriptions>
          </template>
        </div>
        <div v-if="detail" class="notify-detail-actions">
          <ElButton v-if="!detail.read" type="primary" size="small" @click="markRead(detail)">{{ $t('page.notify.markRead') }}</ElButton>
          <ElButton v-if="detail.link" size="small" plain type="primary" @click="router.push(detail.link)">{{ $t('common.view') }}</ElButton>
          <ElButton v-if="canHandle(detail)" size="small" @click="openHandle(detail)">{{ $t('page.notify.handle') }}</ElButton>
          <ElButton v-if="canDeleteNotify(detail)" size="small" type="danger" plain @click="remove(detail)">{{ $t('page.notify.delete') }}</ElButton>
        </div>
        <div class="notify-detail-ft">
          <ElButton size="small" @click="openPreferences">{{ $t('page.notify.preferences') }}</ElButton>
          <ElButton size="small" @click="openDevice">{{ $t('page.notify.device') }}</ElButton>
        </div>
      </aside>
    </div>

    <ElDialog v-model="handleVisible" :title="$t('page.notify.handle')" width="440px">
      <ElInput v-model="handleResult" type="textarea" :rows="3" :placeholder="$t('page.notify.handlePlaceholder')" />
      <template #footer>
        <ElButton @click="handleVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="primary" :loading="handling === detail?.id" @click="submitHandle">{{ $t('page.notify.handle') }}</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="preferencesVisible" :title="$t('page.notify.preferences')" width="620px">
      <p class="mb-12px text-12px text-[var(--el-text-color-secondary)]">{{ $t('page.notify.preferencesHint') }}</p>
      <div v-loading="preferencesLoading" class="notify-preferences">
        <div v-for="item in preferences" :key="item.category" class="notify-preferences__row">
          <span class="notify-preferences__name">
            {{ NOTIFY_CATEGORY_LABELS[item.category] ? $t(NOTIFY_CATEGORY_LABELS[item.category] as App.I18n.I18nKey) : item.category }}
          </span>
          <ElCheckbox
            v-for="channel in NOTIFY_CHANNELS"
            :key="channel"
            :model-value="item.channels.includes(channel) || channel === 'InApp'"
            :disabled="channel === 'InApp'"
            @change="value => togglePreferenceChannel(item.category, channel, Boolean(value))"
          >
            {{ $t(NOTIFY_CHANNEL_LABELS[channel] as App.I18n.I18nKey) }}
          </ElCheckbox>
        </div>
        <ElEmpty v-if="!preferences.length && !preferencesLoading" :description="$t('common.noData')" :image-size="70" />
      </div>
      <template #footer>
        <ElButton @click="preferencesVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="primary" :loading="savingPreferences" @click="savePreferences">{{ $t('page.auth.save') }}</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="deviceVisible" :title="$t('page.notify.device')" width="480px">
      <p class="mb-12px text-12px text-[var(--el-text-color-secondary)]">{{ $t('page.notify.deviceHint') }}</p>
      <ElForm label-width="100px">
        <ElFormItem :label="$t('page.notify.deviceToken')" required>
          <ElInput v-model="deviceToken" :placeholder="$t('page.notify.deviceToken')" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notify.devicePlatform')">
          <ElSelect v-model="devicePlatform" class="w-full">
            <ElOption label="Web" value="Web" />
            <ElOption label="Android" value="Android" />
            <ElOption label="iOS" value="iOS" />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton :loading="deviceBusy" @click="unregisterDevice">{{ $t('page.notify.unregisterDevice') }}</ElButton>
        <ElButton type="primary" :loading="deviceBusy" @click="registerDevice">{{ $t('page.notify.registerDevice') }}</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { cubeApi } from '@/api/cube';
import { $t } from '@/locales';
import { getFieldValue } from '@/shared/field-lookup';
import { renderMarkdown } from '@/shared/ai-markdown';
import {
  normalizeNotifyItem,
  unwrapNotifyPayload,
  NOTIFY_CATEGORIES,
  NOTIFY_CATEGORY_LABELS,
  NOTIFY_CHANNEL_LABELS,
  NOTIFY_CHANNELS,
  type NotifyItem
} from '@/shared/notify';
import { useNotifyStore } from '@/store/modules/notify';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'NotifyCenterPage' });

const router = useRouter();
const notifyStore = useNotifyStore();
const authStore = useAuthStore();

/** 团队共享消息普通成员不可删除（后端仍会校验） */
function canDeleteNotify(item: NotifyItem) {
  return !item.shared || authStore.cubeInfo.isSystemAdmin === true;
}

const loading = ref(false);
const loadError = ref('');
const items = ref<NotifyItem[]>([]);
const total = ref(0);
const counts = ref<Record<string, number>>({});
const pageIndex = ref(1);
const pageSize = ref(20);
const category = ref('');
const readState = ref<'' | 'true' | 'false'>('');
const keyword = ref('');
const dateRange = ref<[string, string] | null>(null);
const isNarrow = ref(false);

const detailLoading = ref(false);
const detailError = ref('');
const detail = ref<NotifyItem | null>(null);
const handling = ref('');
const handleVisible = ref(false);
const handleResult = ref('');

const preferencesVisible = ref(false);
const preferencesLoading = ref(false);
const preferences = ref<Array<{ category: string; channels: string[] }>>([]);
const savingPreferences = ref(false);

const deviceVisible = ref(false);
const deviceToken = ref('');
const devicePlatform = ref('Web');
const deviceBusy = ref(false);

let media: MediaQueryList | null = null;
let lastSeenId = '';

const categories = computed(() => [
  { value: '', label: $t('page.notify.all'), unread: notifyStore.unread },
  ...NOTIFY_CATEGORIES.map(value => ({
    value,
    label: $t((NOTIFY_CATEGORY_LABELS[value] || value) as App.I18n.I18nKey),
    unread: counts.value[value] ?? 0
  }))
]);

const currentCategoryLabel = computed(
  () => categories.value.find(item => item.value === category.value)?.label ?? $t('page.notify.all')
);
const renderedContent = computed(() => renderMarkdown(detail.value?.content ?? ''));

const streamText = computed(() => {
  if (notifyStore.streamStatus === 'connected') return $t('page.notify.streamConnected');
  if (notifyStore.streamStatus === 'fallback') return $t('page.notify.streamFallback');
  return $t('page.notify.streamConnecting');
});

function toItem(raw: unknown) {
  return normalizeNotifyItem(raw);
}

function canHandle(item?: NotifyItem | null): boolean {
  return !!item && !item.handled && !!item.bizId;
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const res = await cubeApi.client.get('/Notify/List', {
      params: {
        pageIndex: pageIndex.value,
        pageSize: pageSize.value,
        category: category.value || undefined,
        read: readState.value === '' ? undefined : readState.value,
        key: keyword.value || undefined,
        start: dateRange.value?.[0] || undefined,
        end: dateRange.value?.[1] || undefined
      }
    });
    const body = unwrapNotifyPayload(res);
    const list = getFieldValue(body, 'items');
    items.value = (Array.isArray(list) ? list : []).map(toItem);
    total.value = Math.max(Number(getFieldValue(body, 'totalCount') ?? 0) || 0, (pageIndex.value - 1) * pageSize.value + items.value.length);
    if (detail.value) {
      const found = items.value.find(item => item.id === detail.value?.id);
      if (found) detail.value = { ...detail.value, ...found };
    }
  } catch {
    items.value = [];
    total.value = 0;
    loadError.value = $t('page.list.loadFailed');
    ElMessage.error($t('page.list.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function loadCounts() {
  try {
    const entries = await Promise.all(
      NOTIFY_CATEGORIES.map(async key => {
        try {
          const res = await cubeApi.client.get('/Notify/List', {
            params: { pageIndex: 1, pageSize: 100, category: key, read: false }
          });
          const data = unwrapNotifyPayload(res);
          const items = getFieldValue(data, 'items');
          return [key, Number(getFieldValue(data, 'totalCount') ?? 0) || (Array.isArray(items) ? items.length : 0)] as const;
        } catch {
          return [key, 0] as const;
        }
      })
    );
    counts.value = Object.fromEntries(entries);
  } catch {
    /* 计数失败不影响主体列表 */
  }
}

function refreshAll() {
  void load();
  void loadCounts();
  void notifyStore.refresh();
}

function selectCategory(value: string) {
  category.value = value;
  pageIndex.value = 1;
  detail.value = null;
  void load();
}

function resetFilters() {
  keyword.value = '';
  readState.value = '';
  dateRange.value = null;
  category.value = '';
  pageIndex.value = 1;
  detail.value = null;
  refreshAll();
}

async function openDetail(item: NotifyItem) {
  detail.value = item;
  detailError.value = '';
  detailLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Notify/Detail', { params: { id: item.id } });
    const data = unwrapNotifyPayload(res);
    if (data) detail.value = normalizeNotifyItem(data);
    if (detail.value && !detail.value.read) {
      await notifyStore.markRead(detail.value);
      const target = items.value.find(exist => exist.id === detail.value?.id);
      if (target) target.read = true;
      void loadCounts();
    }
  } catch {
    // 详情失败时保留列表项内容，并提供重试入口
    detailError.value = $t('page.list.loadFailed');
  } finally {
    detailLoading.value = false;
  }
}

async function markRead(item: NotifyItem) {
  const ok = await notifyStore.markRead(item);
  if (ok) {
    const target = items.value.find(exist => exist.id === item.id);
    if (target) target.read = true;
    if (detail.value?.id === item.id) detail.value = { ...detail.value, read: true };
    ElMessage.success($t('page.notify.read'));
    void loadCounts();
  }
}

async function markAllRead() {
  if (!(await notifyStore.readAll())) {
    ElMessage.error($t('page.list.toolbarFailed'));
    return;
  }
  // 共享消息可能仍未读，刷新列表与分类计数，避免本地误标已读/清零
  await load();
  await loadCounts();
  if (detail.value && !detail.value.shared) detail.value = { ...detail.value, read: true };
  ElMessage.success($t('page.notify.markAllRead'));
}

function openHandle(item: NotifyItem) {
  if (!item.bizId) {
    ElMessage.warning($t('page.notify.markRead'));
    return;
  }
  detail.value = item;
  handleResult.value = '';
  handleVisible.value = true;
}

async function submitHandle() {
  if (!detail.value?.bizId) return;
  handling.value = detail.value.id;
  try {
    await cubeApi.client.post('/Notify/Handle', { bizId: detail.value.bizId, result: handleResult.value });
    ElMessage.success($t('page.notify.handleSuccess'));
    handleVisible.value = false;
    if (detail.value) detail.value = { ...detail.value, handled: true };
    await load();
    await loadCounts();
    await notifyStore.refresh();
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  } finally {
    handling.value = '';
  }
}

async function remove(item: NotifyItem) {
  if (!canDeleteNotify(item)) return;
  try {
    await ElMessageBox.confirm($t('page.notify.deleteConfirm'), $t('common.warning'), { type: 'warning' });
  } catch {
    return;
  }
  try {
    await cubeApi.client.post('/Notify/Delete', { id: item.id });
    items.value = items.value.filter(exist => exist.id !== item.id);
    total.value = Math.max(0, total.value - 1);
    if (detail.value?.id === item.id) detail.value = null;
    ElMessage.success($t('common.deleteSuccess'));
    void loadCounts();
    await notifyStore.refresh();
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  }
}

async function openPreferences() {
  preferencesVisible.value = true;
  preferencesLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Notify/Preferences');
    const data = unwrapNotifyPayload(res);
    preferences.value = (Array.isArray(data) ? data : []).map(raw => ({
      category: String(getFieldValue(raw, 'category') ?? ''),
      channels: (() => {
        const value = getFieldValue(raw, 'channels');
        return Array.isArray(value) ? value.map(String) : String(value ?? '').split(',').filter(Boolean);
      })()
    }));
  } catch {
    preferences.value = [];
  } finally {
    preferencesLoading.value = false;
  }
}

function togglePreferenceChannel(category: string, channel: string, checked: boolean) {
  const target = preferences.value.find(item => item.category === category);
  if (!target) return;
  if (checked && !target.channels.includes(channel)) target.channels.push(channel);
  if (!checked) target.channels = target.channels.filter(item => item !== channel);
}

async function savePreferences() {
  savingPreferences.value = true;
  try {
    for (const item of preferences.value) {
      // 站内信始终保留，避免用户完全收不到消息
      const channels = [...new Set(['InApp', ...item.channels])];
      // eslint-disable-next-line no-await-in-loop
      await cubeApi.client.post('/Notify/SavePreferences', {
        category: item.category,
        channels: channels.join(',')
      });
    }
    ElMessage.success($t('page.notify.preferenceSaved'));
    preferencesVisible.value = false;
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  } finally {
    savingPreferences.value = false;
  }
}

function openDevice() {
  deviceVisible.value = true;
}

async function registerDevice() {
  if (!deviceToken.value.trim()) {
    ElMessage.warning($t('page.notify.deviceTokenRequired'));
    return;
  }
  deviceBusy.value = true;
  try {
    await cubeApi.client.post('/Notify/RegisterDevice', {
      token: deviceToken.value.trim(),
      platform: devicePlatform.value
    });
    ElMessage.success($t('page.notify.deviceRegistered'));
    deviceToken.value = '';
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  } finally {
    deviceBusy.value = false;
  }
}

async function unregisterDevice() {
  if (!deviceToken.value.trim()) {
    ElMessage.warning($t('page.notify.deviceTokenRequired'));
    return;
  }
  deviceBusy.value = true;
  try {
    await cubeApi.client.post('/Notify/UnregisterDevice', { token: deviceToken.value.trim() });
    ElMessage.success($t('page.notify.deviceUnregistered'));
    deviceToken.value = '';
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  } finally {
    deviceBusy.value = false;
  }
}

function categoryText(item: NotifyItem) {
  const key = NOTIFY_CATEGORY_LABELS[item.category];
  return key ? $t(key as App.I18n.I18nKey) : item.category;
}

function onMediaChange(event: MediaQueryListEvent) {
  isNarrow.value = event.matches;
}

watch(
  () => notifyStore.recent[0]?.id,
  id => {
    if (!id || id === lastSeenId) return;
    lastSeenId = id;
    void load();
    void loadCounts();
  }
);

onMounted(async () => {
  media = window.matchMedia('(max-width: 1199px)');
  isNarrow.value = media.matches;
  media.addEventListener('change', onMediaChange);
  await load();
  await loadCounts();
  lastSeenId = notifyStore.recent[0]?.id ?? '';
  await notifyStore.ensureStarted();
});

onBeforeUnmount(() => {
  media?.removeEventListener('change', onMediaChange);
});
</script>

<style scoped>
.notify-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 0;
  padding: 16px;
}

.notify-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.notify-head__main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.notify-head__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 20px;
}

.notify-head__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
}

.notify-head__sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 2px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.notify-head__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.notify-grid {
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr) 360px;
  gap: 16px;
  align-items: start;
  flex: 1;
  min-height: 0;
}

.notify-pane {
  min-width: 0;
  border-radius: 8px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}

.notify-cats {
  display: flex;
  flex-direction: column;
  padding: 12px;
}

.notify-pane__hd {
  padding: 4px 8px 10px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.notify-cat-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.notify-cat {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-primary);
  cursor: pointer;
  text-align: start;
  transition: background 0.15s;
}

.notify-cat:hover {
  background: var(--el-fill-color-light);
}

.notify-cat.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.notify-cat__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notify-cat__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.notify-cat__count.is-zero {
  opacity: 0.55;
}

.notify-cat.is-active .notify-cat__count {
  background: var(--el-color-primary);
  color: #fff;
  opacity: 1;
}

.notify-cats__footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.notify-list-pane {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}

.notify-list-hd {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notify-list-hd__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.notify-list-hd__title {
  font-size: 14px;
  font-weight: 600;
}

.notify-list-hd__sub {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.notify-filters {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.notify-filters__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.notify-filters :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}

.notify-filter__key {
  width: 190px;
}

.notify-filter__range {
  width: 330px;
}

.notify-error {
  margin-top: 4px;
}

.notify-error__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.notify-list {
  flex: 1;
  min-height: 240px;
  overflow-y: auto;
}

.notify-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
  outline: none;
}

.notify-item:hover {
  background: var(--el-fill-color-light);
}

.notify-item:focus-visible {
  box-shadow: inset 0 0 0 2px var(--el-color-primary-light-5);
}

.notify-item--unread {
  background: var(--el-color-primary-light-9);
}

.notify-item--active {
  background: var(--el-color-primary-light-9);
  box-shadow: inset 3px 0 0 var(--el-color-primary);
}

.notify-item__dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 50%;
  background: var(--el-color-primary);
}

.notify-item__dot--read {
  background: var(--el-border-color);
}

.notify-item__main {
  flex: 1;
  min-width: 0;
}

.notify-item__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
}

.notify-item--unread .notify-item__title {
  font-weight: 600;
}

.notify-item__content {
  display: -webkit-box;
  overflow: hidden;
  margin: 3px 0 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.55;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.notify-item__meta {
  display: flex;
  gap: 12px;
  margin-top: 5px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.notify-item__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
}

.notify-list-ft {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.notify-list-ft__total {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.notify-detail-pane {
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}

.notify-detail-hd {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notify-detail-hd__title {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
}

.notify-detail-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
}

.notify-detail-title {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.notify-detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.notify-detail-divider {
  margin: 12px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.notify-detail-empty-text {
  padding: 24px 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}

.notify-detail-info {
  margin-top: 16px;
}

.notify-detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.notify-detail-ft {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.notify-md {
  color: var(--el-text-color-primary);
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.notify-md :deep(p) {
  margin: 0 0 10px;
}

.notify-md :deep(p:last-child) {
  margin-bottom: 0;
}

.notify-md :deep(h1),
.notify-md :deep(h2),
.notify-md :deep(h3) {
  margin: 12px 0 8px;
  font-weight: 600;
  line-height: 1.4;
}

.notify-md :deep(ul),
.notify-md :deep(ol) {
  margin: 0 0 10px;
  padding-inline-start: 20px;
}

.notify-md :deep(code) {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
}

.notify-md :deep(pre) {
  overflow-x: auto;
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
}

.notify-md :deep(pre code) {
  padding: 0;
  background: transparent;
}

.notify-md :deep(a) {
  color: var(--el-color-primary);
}

.notify-md :deep(blockquote) {
  margin: 0 0 10px;
  padding-inline-start: 12px;
  border-inline-start: 3px solid var(--el-color-primary-light-5);
  color: var(--el-text-color-regular);
}

.notify-md :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 10px;
}

.notify-md :deep(th),
.notify-md :deep(td) {
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-lighter);
  text-align: start;
}

.notify-preferences__row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.notify-preferences__name {
  flex: 0 0 80px;
  font-weight: 500;
}

@media (max-width: 1439px) {
  .notify-grid {
    grid-template-columns: 184px minmax(0, 1fr) 330px;
  }

  .notify-filter__range {
    width: 280px;
  }
}

@media (max-width: 1199px) {
  .notify-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .notify-cats {
    overflow-x: auto;
  }

  .notify-pane__hd,
  .notify-cats__footer {
    display: none;
  }

  .notify-cat-list {
    flex-direction: row;
    gap: 8px;
  }

  .notify-cat {
    width: auto;
    flex: none;
    padding: 6px 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 999px;
  }

  .notify-list-pane,
  .notify-detail-pane {
    position: static;
    max-height: none;
    min-height: 0;
  }

  .notify-detail-pane {
    display: none;
  }

  .notify-grid.is-mobile-detail .notify-cats,
  .notify-grid.is-mobile-detail .notify-list-pane {
    display: none;
  }

  .notify-grid.is-mobile-detail .notify-detail-pane {
    display: flex;
  }

  .notify-detail-body {
    overflow-y: visible;
  }
}

@media (max-width: 767px) {
  .notify-item__actions {
    display: none;
  }

  .notify-filters :deep(.el-form-item) {
    width: 100%;
    margin-right: 0;
  }

  .notify-filter__key,
  .notify-filter__range {
    width: 100%;
  }

  .notify-list-ft {
    flex-wrap: wrap;
  }
}
</style>
