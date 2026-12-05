<script setup lang="ts">
/**
 * 远程用户模糊选择
 *
 * 用于日志等大基数关联字段（后端 `itemType=user`）：输入用户名/昵称/手机号，
 * 调 `/Cube/UserSearch?key=` 取前 20 条建议，提交用户编号。
 * 不预加载全量用户，避免用户表过大拖慢页面。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { searchUsers } from '@/api/user-search';
import type { UserSearchOption } from '@/shared/user-search';
import { $t } from '@/locales';

defineOptions({ name: 'UserSearchSelect' });

interface Props {
  /** 当前用户编号（URL 回填时可能是字符串） */
  modelValue?: number | string | null;
  /** 占位提示 */
  placeholder?: string;
  /** 禁用 */
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  placeholder: '',
  disabled: false
});

const emit = defineEmits<{
  'update:modelValue': [value: number | undefined];
}>();

const loading = ref(false);
const options = ref<UserSearchOption[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

/** 当前值归一为数字编号 */
const selectedId = computed(() => {
  const value = Number(props.modelValue);
  return Number.isFinite(value) && value > 0 ? value : undefined;
});

/** 搜索结果可能不含当前选中用户，保留原选项避免回显变成编号 */
function keepSelected(list: UserSearchOption[]) {
  const selected = options.value.find(item => item.value === selectedId.value);
  if (selected && !list.some(item => item.value === selected.value)) list.unshift(selected);
}

async function load(keyword: string) {
  seq += 1;
  const current = seq;
  loading.value = true;
  try {
    const list = await searchUsers(keyword);
    if (current !== seq) return;

    keepSelected(list);
    options.value = list;
  } catch {
    if (current === seq) options.value = [];
  } finally {
    if (current === seq) loading.value = false;
  }
}

/** 输入防抖，避免每个字符都打后端 */
function onSearch(keyword: string) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    load((keyword ?? '').trim());
  }, 300);
}

function onChange(value: unknown) {
  const id = Number(value);
  emit('update:modelValue', Number.isFinite(id) && id > 0 ? id : undefined);
}

watch(
  () => props.modelValue,
  (value, oldValue) => {
    // 外部回填（如 URL userId）但当前选项没有该用户时，补一个编号占位选项
    const id = Number(value);
    if (!Number.isFinite(id) || id <= 0) return;
    if (options.value.some(item => item.value === id)) return;

    options.value = [{ value: id, label: `#${id}` }, ...options.value];
    if (oldValue === undefined || oldValue === null) load('');
  },
  { immediate: true }
);

onMounted(() => {
  // 预填值已在 watch 中触发加载时不再重复请求
  if (!options.value.length) load('');
});

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <ElSelect
    :model-value="selectedId"
    class="user-search-select"
    :placeholder="placeholder || $t('page.search.userPlaceholder')"
    :loading="loading"
    :disabled="disabled"
    filterable
    remote
    remote-show-suffix
    clearable
    :remote-method="onSearch"
    @update:model-value="onChange"
    @visible-change="(visible: boolean) => visible && options.length === 0 && load('')"
  >
    <ElOption v-for="item in options" :key="item.value" :label="item.label" :value="item.value" />
  </ElSelect>
</template>

<style scoped>
.user-search-select {
  width: 100%;
}
</style>
