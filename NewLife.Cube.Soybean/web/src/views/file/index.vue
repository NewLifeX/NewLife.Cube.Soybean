<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { cubeApi } from '@/api/cube';
import { $t } from '@/locales';
import { getFieldValue } from '@/shared/field-lookup';

defineOptions({ name: 'FileManagerPage' });

interface FileEntry {
  name: string;
  fullName: string;
  raw: string;
  directory: boolean;
  lastWrite: string;
  size: string;
}

const loading = ref(false);
const acting = ref('');
const errorMessage = ref('');
const disabled = ref(false);
const entries = ref<FileEntry[]>([]);
const currentPath = ref('');
const sort = ref('');
const uploadInput = ref<HTMLInputElement | null>(null);
const clipboardCount = ref(0);

/** 目录面包屑：根 / a / b */
const crumbs = computed(() => {
  const parts = currentPath.value.split('/').filter(Boolean);
  const list = [{ label: $t('page.fileManager.root'), path: '' }];
  let path = '';
  for (const part of parts) {
    path = path ? `${path}/${part}` : part;
    list.push({ label: part, path });
  }
  return list;
});

function normalizeEntry(raw: unknown): FileEntry {
  return {
    name: String(getFieldValue(raw, 'name') ?? ''),
    fullName: String(getFieldValue(raw, 'fullName') ?? ''),
    raw: String(getFieldValue(raw, 'raw') ?? ''),
    directory: getFieldValue(raw, 'directory') === true,
    lastWrite: String(getFieldValue(raw, 'lastWrite') ?? ''),
    size: String(getFieldValue(raw, 'size') ?? '')
  };
}

async function load(path = currentPath.value) {
  loading.value = true;
  errorMessage.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/File', { params: { r: path, sort: sort.value || undefined } });
    const data = getFieldValue(res, 'data');
    entries.value = (Array.isArray(data) ? data : []).map(normalizeEntry);
    currentPath.value = path;
    disabled.value = false;
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const message = error instanceof Error ? error.message : String(error);
    if (status === 403) {
      disabled.value = true;
      entries.value = [];
      return;
    }
    errorMessage.value = message;
    entries.value = [];
  } finally {
    loading.value = false;
  }
}

function openEntry(entry: FileEntry) {
  if (!entry.directory) return;
  if (entry.name === '../') {
    const parent = currentPath.value.split('/').filter(Boolean).slice(0, -1).join('/');
    void load(parent);
    return;
  }
  void load(entry.fullName);
}

/** 目录操作统一入口：按动作拼接 r 参数 */
async function post(action: string, params: Record<string, unknown>) {
  await cubeApi.client.post(`/Admin/File/${action}`, null, { params });
}

async function uploadFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  acting.value = 'upload';
  try {
    const formData = new FormData();
    formData.append('file', file);
    await cubeApi.client.post('/Admin/File/Upload', formData, { params: { r: currentPath.value } });
    ElMessage.success($t('page.fileManager.uploadSuccess'));
    await load();
  } catch {
    ElMessage.error($t('page.fileManager.uploadFailed'));
  } finally {
    acting.value = '';
  }
}

async function download(entry: FileEntry) {
  if (entry.directory) return;
  acting.value = `download:${entry.raw}`;
  try {
    const res = await cubeApi.client.post<Blob>(
      '/Admin/File/Download',
      null,
      { params: { r: entry.fullName }, responseType: 'blob' }
    );
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data as unknown as BlobPart]);
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = entry.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(objectUrl);
    ElMessage.success($t('page.fileManager.downloadStarted'));
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

async function compress(entry: FileEntry) {
  acting.value = `compress:${entry.raw}`;
  try {
    await post('Compress', { r: entry.fullName });
    ElMessage.success($t('page.fileManager.compressSuccess'));
    await load();
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

async function decompress(entry: FileEntry) {
  acting.value = `decompress:${entry.raw}`;
  try {
    await post('Decompress', { r: entry.fullName });
    ElMessage.success($t('page.fileManager.decompressSuccess'));
    await load();
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

async function copyEntry(entry: FileEntry) {
  acting.value = `copy:${entry.raw}`;
  try {
    await post('Copy', { r: currentPath.value, f: entry.fullName });
    clipboardCount.value += 1;
    ElMessage.success($t('page.fileManager.copySuccess'));
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

async function paste(move: boolean) {
  acting.value = move ? 'move' : 'paste';
  try {
    await post(move ? 'Move' : 'Paste', { r: currentPath.value });
    clipboardCount.value = 0;
    ElMessage.success($t(move ? 'page.fileManager.moveSuccess' : 'page.fileManager.pasteSuccess'));
    await load();
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

async function clearClipboard() {
  try {
    await post('ClearClipboard', { r: currentPath.value });
    clipboardCount.value = 0;
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  }
}

/** 新建文件夹与重命名共用的名称弹窗 */
const nameDialog = ref({
  visible: false,
  mode: 'mkdir' as 'mkdir' | 'rename',
  name: '',
  error: '',
  saving: false,
  target: null as FileEntry | null
});

function openMkdir() {
  nameDialog.value = {
    visible: true,
    mode: 'mkdir',
    name: '',
    error: '',
    saving: false,
    target: null
  };
}

function openRename(entry: FileEntry) {
  nameDialog.value = {
    visible: true,
    mode: 'rename',
    name: entry.name,
    error: '',
    saving: false,
    target: entry
  };
}

/** 名称校验：非空且不含 / \ .. */
function validateEntryName(value: string): string {
  const name = value.trim();
  if (!name) return $t('page.fileManager.nameRequired');
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return $t('page.fileManager.nameInvalid');
  return '';
}

/** 新建目录/重命名统一走表单提交（后端按 form 绑定 r、name） */
async function submitNameDialog() {
  const state = nameDialog.value;
  const name = state.name.trim();
  const invalid = validateEntryName(name);
  if (invalid) {
    state.error = invalid;
    return;
  }
  const parent = state.mode === 'mkdir' ? currentPath.value : (state.target?.fullName ?? '');
  if (state.mode === 'rename' && name === state.target?.name) {
    state.visible = false;
    return;
  }

  state.saving = true;
  state.error = '';
  try {
    const formData = new FormData();
    formData.append('r', parent);
    formData.append('name', name);
    await cubeApi.client.post(`/Admin/File/${state.mode === 'mkdir' ? 'Mkdir' : 'Rename'}`, formData);
    ElMessage.success($t(state.mode === 'mkdir' ? 'page.fileManager.created' : 'page.fileManager.renamed'));
    state.visible = false;
    await load();
  } catch (error) {
    const body = (error as { response?: { data?: { message?: string } } })?.response?.data;
    state.error = body?.message || (error instanceof Error ? error.message : $t('page.fileManager.actionFailed'));
  } finally {
    state.saving = false;
  }
}

async function removeEntry(entry: FileEntry) {
  try {
    await ElMessageBox.confirm(
      $t('page.fileManager.deleteConfirm', { name: entry.name }),
      $t('common.warning'),
      { type: 'warning' }
    );
  } catch {
    return;
  }
  acting.value = `delete:${entry.raw}`;
  try {
    await post('Delete', { r: entry.fullName });
    ElMessage.success($t('page.fileManager.deleteSuccess'));
    await load();
  } catch {
    ElMessage.error($t('page.fileManager.actionFailed'));
  } finally {
    acting.value = '';
  }
}

function isArchive(entry: FileEntry) {
  return /\.(zip|gz|rar|7z|tar)$/i.test(entry.name);
}

/** 表格插槽行为宽松类型，统一转成 FileEntry */
function asEntry(row: unknown) {
  return row as FileEntry;
}

onMounted(() => load(''));
</script>

<template>
  <div class="file-page">
    <ElCard shadow="never" class="file-page__card">
      <template #header>
        <div class="file-page__header">
          <div class="min-w-0 flex-y-center gap-8px">
            <SvgIcon icon="mdi:folder-outline" class="text-20px text-primary" />
            <span class="text-16px font-600">{{ $t('page.fileManager.title') }}</span>
          </div>
          <div class="flex-y-center flex-wrap justify-end gap-8px">
            <ElSelect v-model="sort" class="w-120px" @change="load()">
              <ElOption :label="$t('page.fileManager.name')" value="" />
              <ElOption :label="$t('page.fileManager.size')" value="size" />
              <ElOption :label="$t('page.fileManager.lastWrite')" value="lastwrite" />
            </ElSelect>
            <ElButton :loading="loading" @click="load()">
              <SvgIcon icon="mdi:refresh" class="mr-4px text-icon" />
              {{ $t('common.refresh') }}
            </ElButton>
            <ElButton @click="uploadInput?.click()">
              <SvgIcon icon="mdi:upload" class="mr-4px text-icon" />
              {{ $t('page.fileManager.upload') }}
            </ElButton>
            <ElButton @click="openMkdir">
              <SvgIcon icon="mdi:folder-plus" class="mr-4px text-icon" />
              {{ $t('page.fileManager.newFolder') }}
            </ElButton>
            <ElButton :disabled="!clipboardCount" @click="paste(false)">
              {{ $t('page.fileManager.paste') }}
            </ElButton>
            <ElButton :disabled="!clipboardCount" @click="paste(true)">
              {{ $t('page.fileManager.move') }}
            </ElButton>
            <ElButton v-if="clipboardCount" text @click="clearClipboard">
              {{ $t('page.fileManager.clearClipboard') }}
            </ElButton>
            <input ref="uploadInput" type="file" class="hidden" @change="uploadFile" />
          </div>
        </div>
      </template>

      <ElAlert
        v-if="clipboardCount"
        type="info"
        :closable="false"
        show-icon
        :title="$t('page.fileManager.clipboard', { count: clipboardCount })"
        class="mb-12px"
      />

      <ElResult
        v-if="disabled"
        icon="warning"
        :title="$t('page.fileManager.disabled')"
        :sub-title="$t('page.fileManager.disabledHint')"
      >
        <template #extra>
          <ElButton type="primary" @click="load('')">{{ $t('page.list.retry') }}</ElButton>
        </template>
      </ElResult>

      <ElResult v-else-if="errorMessage" icon="error" :title="$t('page.fileManager.loadFailed')" :sub-title="errorMessage">
        <template #extra>
          <ElButton type="primary" @click="load()">{{ $t('page.list.retry') }}</ElButton>
        </template>
      </ElResult>

      <template v-else>
        <ElBreadcrumb separator="/" class="mb-12px">
          <ElBreadcrumbItem v-for="(crumb, index) in crumbs" :key="crumb.path">
            <ElLink v-if="index < crumbs.length - 1" type="primary" @click="load(crumb.path)">
              {{ crumb.label }}
            </ElLink>
            <span v-else>{{ crumb.label }}</span>
          </ElBreadcrumbItem>
        </ElBreadcrumb>

        <ElTable v-loading="loading" :data="entries" border stripe height="calc(100vh - 300px)">
          <ElTableColumn :label="$t('page.fileManager.name')" min-width="260">
            <template #default="{ row }">
              <div class="flex-y-center gap-8px">
                <SvgIcon
                  :icon="row.directory ? 'mdi:folder' : 'mdi:file-outline'"
                  class="text-18px"
                  :class="row.directory ? 'text-warning' : 'text-[var(--el-text-color-secondary)]'"
                />
                <ElLink v-if="row.directory" type="primary" @click="openEntry(asEntry(row))">{{ row.name }}</ElLink>
                <span v-else>{{ row.name }}</span>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('page.fileManager.kind')" width="100" align="center">
            <template #default="{ row }">
              {{ row.directory ? $t('page.fileManager.folder') : $t('page.fileManager.file') }}
            </template>
          </ElTableColumn>
          <ElTableColumn prop="size" :label="$t('page.fileManager.size')" width="110" align="right" />
          <ElTableColumn prop="lastWrite" :label="$t('page.fileManager.lastWrite')" width="180" align="center" />
          <ElTableColumn :label="$t('common.operate')" width="360" fixed="right" align="center">
            <template #default="{ row }">
              <ElButton v-if="!row.directory" link type="primary" @click="download(asEntry(row))">
                {{ $t('page.fileManager.download') }}
              </ElButton>
              <ElButton link type="primary" @click="compress(asEntry(row))">{{ $t('page.fileManager.compress') }}</ElButton>
              <ElButton v-if="isArchive(asEntry(row))" link type="primary" @click="decompress(asEntry(row))">
                {{ $t('page.fileManager.decompress') }}
              </ElButton>
              <ElButton link type="primary" @click="copyEntry(asEntry(row))">{{ $t('page.fileManager.copy') }}</ElButton>
              <ElButton link type="primary" @click="openRename(asEntry(row))">{{ $t('page.fileManager.rename') }}</ElButton>
              <ElButton link type="danger" @click="removeEntry(asEntry(row))">{{ $t('page.fileManager.delete') }}</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty :description="$t('page.fileManager.empty')" :image-size="90" />
          </template>
        </ElTable>
      </template>
    </ElCard>

    <ElDialog
      v-model="nameDialog.visible"
      :title="$t(nameDialog.mode === 'mkdir' ? 'page.fileManager.newFolder' : 'page.fileManager.rename')"
      width="420px"
    >
      <ElForm label-position="top" @submit.prevent>
        <ElFormItem
          :label="$t('page.fileManager.name')"
          :error="nameDialog.error || undefined"
        >
          <ElInput
            v-model="nameDialog.name"
            :placeholder="$t(nameDialog.mode === 'mkdir' ? 'page.fileManager.newFolderHint' : 'page.fileManager.renameHint')"
            clearable
            @keyup.enter="submitNameDialog"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="nameDialog.visible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="primary" :loading="nameDialog.saving" @click="submitNameDialog">
          {{ $t(nameDialog.mode === 'mkdir' ? 'page.fileManager.create' : 'common.confirm') }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.file-page {
  height: 100%;
  padding: 16px;
}

.file-page__card {
  height: 100%;
  border-radius: 8px;
}

.file-page__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
