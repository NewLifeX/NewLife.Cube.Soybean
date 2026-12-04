<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { cubeApi } from '@/api/cube';
import { $t } from '@/locales';
import { getFieldValue } from '@/shared/field-lookup';
import { NOTIFY_CATEGORIES, NOTIFY_CATEGORY_LABELS, NOTIFY_CHANNEL_LABELS, NOTIFY_CHANNELS } from '@/shared/notify';

defineOptions({ name: 'NotificationSendPage' });

type TabKey = 'send' | 'records' | 'templates';

const activeTab = ref<TabKey>('send');

const sending = ref(false);
const form = reactive({
  title: '',
  content: '',
  category: 'System',
  level: 'Info',
  scope: 'Each' as 'Each' | 'Any',
  userIds: '',
  roleIds: [] as number[],
  departmentIds: '',
  all: false,
  toAdmins: false,
  templateCode: '',
  link: '',
  bizId: '',
  cancelOnRead: true,
  expireTime: '',
  channels: ['InApp'] as string[],
  channelDelays: '0'
});

const levels = ['Info', 'Success', 'Warning', 'Error'];

const roleOptions = ref<Array<{ id: number; name: string }>>([]);

async function loadRoles() {
  try {
    const res = await cubeApi.page.getList<Record<string, unknown>>('/Admin/Role', { pageIndex: 1, pageSize: 1000 });
    const rows = getFieldValue(res, 'data');
    roleOptions.value = (Array.isArray(rows) ? rows : [])
      .map(row => ({ id: Number(getFieldValue(row, 'id') ?? 0), name: String(getFieldValue(row, 'name') ?? '') }))
      .filter(item => item.id > 0);
  } catch {
    roleOptions.value = [];
  }
}

function splitIds(value: string) {
  return value
    .split(/[,，\s]+/)
    .map(item => Number(item.trim()))
    .filter(id => Number.isFinite(id) && id > 0);
}

function delayList() {
  return form.channelDelays
    .split(/[,，\s]+/)
    .map(item => Number(item.trim()))
    .filter(value => Number.isFinite(value));
}

async function send() {
  if (!form.title.trim() || !form.content.trim()) {
    ElMessage.warning($t('page.notificationSend.requiredTitle'));
    return;
  }
  const userIds = splitIds(form.userIds);
  const departmentIds = splitIds(form.departmentIds);
  if (!form.all && !form.toAdmins && !userIds.length && !form.roleIds.length && !departmentIds.length) {
    ElMessage.warning($t('page.notificationSend.recipientsRequired'));
    return;
  }

  sending.value = true;
  try {
    const res = await cubeApi.client.post('/Admin/NotificationSend/Send', {
      title: form.title.trim(),
      content: form.content,
      category: form.category,
      level: form.level,
      scope: form.scope,
      userIds,
      roleIds: form.roleIds,
      departmentIds,
      all: form.all,
      toAdmins: form.toAdmins,
      templateCode: form.templateCode || undefined,
      link: form.link || undefined,
      bizId: form.bizId || undefined,
      cancelOnRead: form.cancelOnRead,
      expireTime: form.expireTime || undefined,
      channels: form.channels.length ? form.channels : ['InApp'],
      channelDelays: delayList()
    });
    const data = getFieldValue(res, 'data') ?? {};
    ElMessage.success(
      $t('page.notificationSend.sendSuccess', { recipients: String(getFieldValue(data, 'recipients') ?? 0) })
    );
  } catch {
    ElMessage.error($t('page.notificationSend.sendFailed'));
  } finally {
    sending.value = false;
  }
}

/* ---------------- 投递记录 ---------------- */

interface RecordView {
  id: number;
  bizId: string;
  channel: string;
  userId: number;
  category: string;
  read: boolean;
  handled: boolean;
  success: boolean;
  createTime: string;
}

const records = ref<RecordView[]>([]);
const recordTotal = ref(0);
const recordPage = ref(1);
const recordPageSize = ref(20);
const recordsLoading = ref(false);
const recordFilters = reactive({ bizId: '', channel: '', key: '' });

async function loadRecords() {
  recordsLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Admin/NotificationSend/Records', {
      params: {
        pageIndex: recordPage.value,
        pageSize: recordPageSize.value,
        bizId: recordFilters.bizId || undefined,
        channel: recordFilters.channel || undefined,
        key: recordFilters.key || undefined
      }
    });
    const data = getFieldValue(res, 'data');
    const list = Array.isArray(data) ? data : Array.isArray(getFieldValue(data, 'items')) ? getFieldValue(data, 'items') : [];
    records.value = (Array.isArray(list) ? list : []).map(raw => ({
      id: Number(getFieldValue(raw, 'id') ?? 0),
      bizId: String(getFieldValue(raw, 'bizId') ?? ''),
      channel: String(getFieldValue(raw, 'channel') ?? ''),
      userId: Number(getFieldValue(raw, 'userId') ?? 0),
      category: String(getFieldValue(raw, 'category') ?? ''),
      read: getFieldValue(raw, 'read') === true,
      handled: getFieldValue(raw, 'handled') === true,
      success: String(getFieldValue(raw, 'status') ?? '') === 'Success' || getFieldValue(raw, 'success') === true,
      createTime: String(getFieldValue(raw, 'createTime') ?? '')
    }));
    recordTotal.value =
      Number(getFieldValue(data, 'totalCount') ?? 0) ||
      Number(getFieldValue(res, 'page') && getFieldValue(getFieldValue(res, 'page'), 'totalCount')) ||
      0;
  } catch {
    records.value = [];
    recordTotal.value = 0;
  } finally {
    recordsLoading.value = false;
  }
}

async function retry(record: RecordView) {
  try {
    await cubeApi.client.post('/Admin/NotificationSend/Retry', null, { params: { id: record.id } });
    ElMessage.success($t('page.notificationSend.retried'));
    await loadRecords();
  } catch {
    ElMessage.error($t('page.notificationSend.sendFailed'));
  }
}

/* ---------------- 模板 ---------------- */

interface TemplateView {
  code: string;
  title: string;
  content: string;
  smsContent: string;
  pushContent: string;
  link: string;
  channels: string;
}

const templates = ref<TemplateView[]>([]);
const templatesLoading = ref(false);
const templateVisible = ref(false);
const templateSaving = ref(false);
const templateForm = reactive<TemplateView>({
  code: '',
  title: '',
  content: '',
  smsContent: '',
  pushContent: '',
  link: '',
  channels: 'InApp'
});

async function loadTemplates() {
  templatesLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Admin/NotificationSend/Templates');
    const data = getFieldValue(res, 'data');
    templates.value = (Array.isArray(data) ? data : []).map(raw => ({
      code: String(getFieldValue(raw, 'code') ?? ''),
      title: String(getFieldValue(raw, 'title') ?? ''),
      content: String(getFieldValue(raw, 'content') ?? ''),
      smsContent: String(getFieldValue(raw, 'smsContent') ?? ''),
      pushContent: String(getFieldValue(raw, 'pushContent') ?? ''),
      link: String(getFieldValue(raw, 'link') ?? ''),
      channels: String(getFieldValue(raw, 'channels') ?? '')
    }));
  } catch {
    templates.value = [];
  } finally {
    templatesLoading.value = false;
  }
}

function openTemplate(item?: TemplateView) {
  Object.assign(templateForm, {
    code: item?.code ?? '',
    title: item?.title ?? '',
    content: item?.content ?? '',
    smsContent: item?.smsContent ?? '',
    pushContent: item?.pushContent ?? '',
    link: item?.link ?? '',
    channels: item?.channels ?? 'InApp'
  });
  templateVisible.value = true;
}

async function saveTemplate() {
  if (!templateForm.code.trim()) {
    ElMessage.warning($t('page.notificationSend.templateCodeRequired'));
    return;
  }
  templateSaving.value = true;
  try {
    await cubeApi.client.post('/Admin/NotificationSend/SaveTemplate', {
      code: templateForm.code.trim(),
      title: templateForm.title,
      content: templateForm.content,
      smsContent: templateForm.smsContent,
      pushContent: templateForm.pushContent,
      link: templateForm.link,
      channels: templateForm.channels
    });
    ElMessage.success($t('page.notificationSend.templateSaved'));
    templateVisible.value = false;
    await loadTemplates();
  } catch {
    ElMessage.error($t('page.notificationSend.sendFailed'));
  } finally {
    templateSaving.value = false;
  }
}

async function deleteTemplate(code: string) {
  try {
    await ElMessageBox.confirm($t('common.confirmDelete'), $t('common.warning'), { type: 'warning' });
  } catch {
    return;
  }
  try {
    await cubeApi.client.post('/Admin/NotificationSend/DeleteTemplate', null, { params: { code } });
    ElMessage.success($t('page.notificationSend.templateDeleted'));
    await loadTemplates();
  } catch {
    ElMessage.error($t('page.notificationSend.sendFailed'));
  }
}

function handleTabChange(name: string | number) {
  if (name === 'records') void loadRecords();
  if (name === 'templates') void loadTemplates();
}

/** 表格插槽行类型收敛 */
function asRecord(row: unknown) {
  return row as RecordView;
}

function asTemplate(row: unknown) {
  return row as TemplateView;
}

const categoryOptions = computed(() =>
  NOTIFY_CATEGORIES.map(value => ({
    value,
    label: $t((NOTIFY_CATEGORY_LABELS[value] || value) as App.I18n.I18nKey)
  }))
);

onMounted(loadRoles);
</script>

<template>
  <div class="notify-send-page">
    <ElCard shadow="never" class="notify-send-page__card">
      <template #header>
        <div class="flex-y-center justify-between">
          <div>
            <div class="text-16px font-600">{{ $t('page.notificationSend.title') }}</div>
            <div class="pt-2px text-12px text-[var(--el-text-color-secondary)]">
              {{ $t('page.notificationSend.subtitle') }}
            </div>
          </div>
        </div>
      </template>

      <ElTabs v-model="activeTab" @tab-change="handleTabChange">
        <ElTabPane :label="$t('page.notificationSend.send')" name="send">
          <ElForm label-width="120px" class="notify-send-form">
            <div class="grid grid-cols-1 gap-x-16px md:grid-cols-2">
              <ElFormItem :label="$t('page.notificationSend.titleField')" required>
                <ElInput v-model="form.title" maxlength="100" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.templateCode')">
                <ElInput v-model="form.templateCode" :placeholder="$t('page.notificationSend.templateHint')" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.category')">
                <ElSelect v-model="form.category" class="w-full">
                  <ElOption v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value" />
                </ElSelect>
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.level')">
                <ElSelect v-model="form.level" class="w-full">
                  <ElOption v-for="level in levels" :key="level" :label="level" :value="level" />
                </ElSelect>
              </ElFormItem>
            </div>

            <ElFormItem :label="$t('page.notificationSend.content')" required>
              <ElInput v-model="form.content" type="textarea" :rows="4" />
            </ElFormItem>

            <ElFormItem :label="$t('page.notificationSend.recipients')">
              <div class="recipients">
                <ElCheckbox v-model="form.all">{{ $t('page.notificationSend.all') }}</ElCheckbox>
                <ElCheckbox v-model="form.toAdmins">{{ $t('page.notificationSend.toAdmins') }}</ElCheckbox>
                <ElSelect v-model="form.scope" class="w-140px">
                  <ElOption :label="$t('page.notificationSend.scopeEach')" value="Each" />
                  <ElOption :label="$t('page.notificationSend.scopeAny')" value="Any" />
                </ElSelect>
              </div>
            </ElFormItem>

            <div class="grid grid-cols-1 gap-x-16px md:grid-cols-2">
              <ElFormItem :label="$t('page.notificationSend.userIds')">
                <ElInput v-model="form.userIds" :placeholder="'42, 43'" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.roleIds')">
                <ElSelect v-model="form.roleIds" multiple collapse-tags filterable class="w-full">
                  <ElOption v-for="role in roleOptions" :key="role.id" :label="role.name" :value="role.id" />
                </ElSelect>
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.departmentIds')">
                <ElInput v-model="form.departmentIds" :placeholder="'1, 2'" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.link')">
                <ElInput v-model="form.link" placeholder="/tasks/123" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.bizId')">
                <ElInput v-model="form.bizId" placeholder="task:20261123:8f3a" />
              </ElFormItem>
              <ElFormItem :label="$t('page.notificationSend.expireTime')">
                <ElDatePicker
                  v-model="form.expireTime"
                  type="datetime"
                  value-format="YYYY-MM-DDTHH:mm:ss"
                  class="w-full"
                />
              </ElFormItem>
            </div>

            <ElFormItem :label="$t('page.notificationSend.channels')">
              <ElCheckboxGroup v-model="form.channels">
                <ElCheckbox v-for="channel in NOTIFY_CHANNELS" :key="channel" :value="channel">
                  {{ $t(NOTIFY_CHANNEL_LABELS[channel] as App.I18n.I18nKey) }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </ElFormItem>
            <ElFormItem :label="$t('page.notificationSend.channelDelays')">
              <ElInput v-model="form.channelDelays" placeholder="0, 30, 60" />
              <div class="w-full pt-2px text-12px text-[var(--el-text-color-secondary)]">
                {{ $t('page.notificationSend.channelDelays') }}
              </div>
            </ElFormItem>
            <ElFormItem>
              <ElCheckbox v-model="form.cancelOnRead">{{ $t('page.notificationSend.cancelOnRead') }}</ElCheckbox>
            </ElFormItem>
            <ElFormItem>
              <ElButton type="primary" :loading="sending" @click="send">
                {{ $t('page.notificationSend.send') }}
              </ElButton>
            </ElFormItem>
          </ElForm>
        </ElTabPane>

        <ElTabPane :label="$t('page.notificationSend.records')" name="records">
          <div class="mb-12px flex-y-center flex-wrap gap-8px">
            <ElInput v-model="recordFilters.bizId" class="w-220px" :placeholder="$t('page.notificationSend.bizId')" />
            <ElInput v-model="recordFilters.key" class="w-180px" :placeholder="$t('page.notify.keyword')" />
            <ElSelect v-model="recordFilters.channel" clearable class="w-140px">
              <ElOption v-for="channel in NOTIFY_CHANNELS" :key="channel" :label="channel" :value="channel" />
            </ElSelect>
            <ElButton type="primary" @click="loadRecords">{{ $t('page.notify.query') }}</ElButton>
          </div>
          <ElTable v-loading="recordsLoading" :data="records" border stripe>
            <ElTableColumn prop="bizId" :label="$t('page.notificationSend.bizId')" min-width="200" show-overflow-tooltip />
            <ElTableColumn prop="channel" :label="$t('page.notificationSend.recordChannel')" width="110" align="center" />
            <ElTableColumn prop="userId" :label="$t('page.notificationSend.recordUser')" width="90" align="center" />
            <ElTableColumn :label="$t('page.notificationSend.recordSuccess')" width="120" align="center">
              <template #default="{ row }">
                <ElTag :type="row.success ? 'success' : 'warning'" size="small" effect="plain">
                  {{ row.success ? $t('page.notificationSend.success') : $t('page.notificationSend.failed') }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn :label="$t('page.notificationSend.recordRead')" width="90" align="center">
              <template #default="{ row }">{{ row.read ? $t('common.yesOrNo.yes') : $t('common.yesOrNo.no') }}</template>
            </ElTableColumn>
            <ElTableColumn prop="createTime" :label="$t('page.notificationSend.recordTime')" width="180" align="center" />
            <ElTableColumn :label="$t('common.operate')" width="100" align="center" fixed="right">
              <template #default="{ row }">
                <ElButton link type="primary" @click="retry(asRecord(row))">{{ $t('page.notificationSend.retry') }}</ElButton>
              </template>
            </ElTableColumn>
            <template #empty>
              <ElEmpty :description="$t('common.noData')" :image-size="80" />
            </template>
          </ElTable>
          <div class="pt-12px flex justify-end">
            <ElPagination
              v-model:current-page="recordPage"
              v-model:page-size="recordPageSize"
              background
              :total="recordTotal"
              layout="total, sizes, prev, pager, next"
              @current-change="loadRecords"
              @size-change="loadRecords"
            />
          </div>
        </ElTabPane>

        <ElTabPane :label="$t('page.notificationSend.templates')" name="templates">
          <div class="mb-12px flex justify-end">
            <ElButton type="primary" @click="openTemplate()">{{ $t('page.notificationSend.newTemplate') }}</ElButton>
          </div>
          <ElTable v-loading="templatesLoading" :data="templates" border stripe>
            <ElTableColumn prop="code" :label="$t('page.notificationSend.templateCode')" min-width="160" />
            <ElTableColumn prop="title" :label="$t('page.notificationSend.titleField')" min-width="200" show-overflow-tooltip />
            <ElTableColumn prop="content" :label="$t('page.notificationSend.content')" min-width="240" show-overflow-tooltip />
            <ElTableColumn prop="channels" :label="$t('page.notificationSend.channels')" min-width="160" />
            <ElTableColumn :label="$t('common.operate')" width="160" align="center" fixed="right">
              <template #default="{ row }">
                <ElButton link type="primary" @click="openTemplate(asTemplate(row))">{{ $t('common.edit') }}</ElButton>
                <ElButton link type="danger" @click="deleteTemplate(asTemplate(row).code)">
                  {{ $t('page.notificationSend.deleteTemplate') }}
                </ElButton>
              </template>
            </ElTableColumn>
            <template #empty>
              <ElEmpty :description="$t('page.notificationSend.noTemplates')" :image-size="80" />
            </template>
          </ElTable>
        </ElTabPane>
      </ElTabs>
    </ElCard>

    <ElDialog v-model="templateVisible" :title="$t('page.notificationSend.template')" width="620px">
      <ElForm label-width="110px">
        <ElFormItem :label="$t('page.notificationSend.templateCode')" required>
          <ElInput v-model="templateForm.code" :disabled="Boolean(templates.find(item => item.code === templateForm.code))" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notificationSend.titleField')">
          <ElInput v-model="templateForm.title" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notificationSend.content')">
          <ElInput v-model="templateForm.content" type="textarea" :rows="3" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notify.channelSms')">
          <ElInput v-model="templateForm.smsContent" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notify.channelAppPush')">
          <ElInput v-model="templateForm.pushContent" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notificationSend.link')">
          <ElInput v-model="templateForm.link" />
        </ElFormItem>
        <ElFormItem :label="$t('page.notificationSend.channels')">
          <ElInput v-model="templateForm.channels" placeholder="InApp,Mail,Sms,AppPush" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="templateVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="primary" :loading="templateSaving" @click="saveTemplate">
          {{ $t('page.notificationSend.saveTemplate') }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.notify-send-page {
  padding: 16px;
}

.notify-send-page__card {
  border-radius: 8px;
}

.notify-send-form {
  max-width: 980px;
}

.recipients {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
</style>
