<script setup lang="ts">
import { computed, ref } from 'vue';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';

defineOptions({ name: 'FileUploader' });

interface Props {
  /** 当前文件地址 */
  modelValue?: string;
  /** 实体接口前缀，如 /Admin/User */
  apiType: string;
  /** 主记录编号（新增为 0） */
  recordId?: number | string;
  /** 接受的文件类型 */
  accept?: string;
  /** 是否图片预览模式 */
  image?: boolean;
  /** 占位提示 */
  placeholder?: string;
  /** 大小上限（MB），默认 20；0 表示不限制 */
  maxSizeMb?: number;
  /** 只读查看：保留图片预览/文件下载，不显示上传与清除按钮 */
  readonly?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  recordId: 0,
  accept: '',
  image: false,
  placeholder: '',
  maxSizeMb: 20,
  readonly: false
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const uploading = ref(false);
const input = ref<HTMLInputElement | null>(null);

const value = computed(() => String(props.modelValue ?? ''));

/** 图片地址：完整 URL / 绝对路径 / data 直接显示，其余回退附件下载地址 */
const previewSrc = computed(() => {
  const text = value.value.trim();
  if (!text) return '';
  if (/^(https?:\/\/|\/|data:)/i.test(text)) return text;
  const id = Number(props.recordId) || 0;
  return `/Cube/Attachment?id=${id}&file=${encodeURIComponent(text)}`;
});

function choose() {
  input.value?.click();
}

/** 扩展名白名单：accept 形如 `.png,.jpg,image/*`，通配类型交给浏览器 */
function matchesAccept(name: string) {
  const accept = String(props.accept ?? '').trim();
  if (!accept) return true;
  const ext = `.${name.split('.').pop()?.toLowerCase() ?? ''}`;
  return accept
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
    .some(item => item === ext || (item.endsWith('/*') && String(props.image)));
}

/** 上传前校验类型与大小，避免把超大文件推到后端 */
function validate(file: File) {
  if (props.maxSizeMb > 0 && file.size > props.maxSizeMb * 1024 * 1024) {
    window.$message?.warning($t('page.form.uploadTooLarge', { size: props.maxSizeMb }));
    return false;
  }
  if (!matchesAccept(file.name)) {
    window.$message?.warning($t('page.form.uploadTypeRejected', { accept: props.accept }));
    return false;
  }
  return true;
}

async function onChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;
  if (!validate(file)) return;

  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile(props.apiType, file, { id: Number(props.recordId) || 0 });
    const data = getFieldValue(res, 'data') ?? {};
    const url = String(
      getFieldValue(data, 'url') ??
        getFieldValue(data, 'filePath') ??
        getFieldValue(data, 'path') ??
        getFieldValue(data, 'name') ??
        ''
    );
    if (url) {
      emit('update:modelValue', url);
      window.$message?.success($t('page.form.uploadSuccess'));
    } else {
      window.$message?.error($t('page.form.uploadFailed'));
    }
  } catch {
    // 请求层已提示
  } finally {
    uploading.value = false;
  }
}

function clear() {
  emit('update:modelValue', '');
}
</script>

<template>
  <div class="file-uploader">
    <template v-if="image">
      <ElImage
        v-if="previewSrc"
        :src="previewSrc"
        :preview-src-list="[previewSrc]"
        :preview-teleported="true"
        fit="cover"
        class="file-uploader__preview"
      />
      <div v-else class="file-uploader__preview file-uploader__preview--empty">
        <SvgIcon icon="mdi:image-outline" class="text-20px" />
      </div>
    </template>
    <ElInput :model-value="value" :placeholder="placeholder" class="flex-1" readonly />
    <ElLink v-if="value && !image" :href="previewSrc" target="_blank" type="primary">
      {{ $t('page.form.download') }}
    </ElLink>
    <ElButton v-if="!readonly" :loading="uploading" @click="choose">{{ $t('page.form.chooseFile') }}</ElButton>
    <ElButton v-if="value && !readonly" text @click="clear">{{ $t('page.form.clear') }}</ElButton>
    <input ref="input" type="file" class="hidden" :accept="accept" @change="onChange" />
  </div>
</template>

<style scoped>
.file-uploader {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.file-uploader__preview {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  object-fit: cover;
  background: var(--el-fill-color-light);
}

.file-uploader__preview--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--el-border-color);
  color: var(--el-text-color-placeholder);
}
</style>
