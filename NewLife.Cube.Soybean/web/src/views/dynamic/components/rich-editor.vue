<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { $t } from '@/locales';

defineOptions({ name: 'RichEditor' });

interface Props {
  /** 当前值 */
  modelValue?: string;
  /** 编辑模式：html=富文本，markdown=Markdown 文本 */
  mode?: 'html' | 'markdown';
  /** 占位提示 */
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  mode: 'html',
  placeholder: ''
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const editor = ref<HTMLElement | null>(null);
const markdown = ref(props.modelValue ?? '');

const COMMANDS: Array<{ command: string; icon: string; title: string }> = [
  { command: 'bold', icon: 'mdi:format-bold', title: 'Bold' },
  { command: 'italic', icon: 'mdi:format-italic', title: 'Italic' },
  { command: 'underline', icon: 'mdi:format-underline', title: 'Underline' },
  { command: 'insertUnorderedList', icon: 'mdi:format-list-bulleted', title: 'Bullet list' },
  { command: 'insertOrderedList', icon: 'mdi:format-list-numbered', title: 'Numbered list' },
  { command: 'formatBlock', icon: 'mdi:format-header-2', title: 'Heading' }
];

function exec(command: string) {
  if (!editor.value) return;
  editor.value.focus();
  const value = command === 'formatBlock' ? 'H2' : undefined;
  document.execCommand(command, false, value);
  sync();
}

function sync() {
  emit('update:modelValue', editor.value?.innerHTML ?? '');
}

function syncFromModel() {
  if (!editor.value) return;
  const text = props.modelValue ?? '';
  if (editor.value.innerHTML !== text) editor.value.innerHTML = text;
}

watch(
  () => props.modelValue,
  () => {
    if (props.mode === 'html') syncFromModel();
    else markdown.value = props.modelValue ?? '';
  }
);

watch(markdown, value => emit('update:modelValue', value));

onMounted(async () => {
  await nextTick();
  if (props.mode === 'html') syncFromModel();
});
</script>

<template>
  <div v-if="mode === 'markdown'" class="markdown-editor">
    <ElInput
      v-model="markdown"
      type="textarea"
      :rows="6"
      :placeholder="placeholder || 'Markdown'"
      class="markdown-editor__input"
    />
  </div>
  <div v-else class="rich-editor">
    <div class="rich-editor__toolbar">
      <ElButton v-for="item in COMMANDS" :key="item.command" link :title="item.title" @click="exec(item.command)">
        <SvgIcon :icon="item.icon" class="text-16px" />
      </ElButton>
    </div>
    <div
      ref="editor"
      class="rich-editor__body"
      contenteditable="true"
      :data-placeholder="placeholder || $t('page.form.groupMore')"
      @input="sync"
      @blur="sync"
    />
  </div>
</template>

<style scoped>
.rich-editor {
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
}

.rich-editor__toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.rich-editor__body {
  min-height: 120px;
  max-height: 320px;
  overflow: auto;
  padding: 8px 10px;
  outline: none;
}

.rich-editor__body:empty::before {
  color: var(--el-text-color-placeholder);
  content: attr(data-placeholder);
}

.markdown-editor {
  width: 100%;
}
</style>
