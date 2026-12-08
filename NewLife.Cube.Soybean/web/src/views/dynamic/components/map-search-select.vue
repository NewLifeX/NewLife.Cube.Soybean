<script setup lang="ts">
/**
 * 关联字段远程模糊选择（对齐 SPA-20r，基准 `NewLife.Cube.Vue/web/core/components/MapSelect.vue`）
 *
 * 外键搜索项没有 `dataSource`（关联表行数超过 MaxDropDownList）时使用：
 * 用户走 `/Cube/UserSearch?key=`，其它实体走 `/api/{entity}?q=` 取前 20 条，
 * 显示 `mapProvider.display`，提交关联键。不预加载全量关联表。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { searchMapOptions } from '@/api/map-search';
import { keepSelectedMapOption, normalizeMapKey, readMapProvider } from '@/shared/map-provider';
import type { MapProviderMeta, MapSearchOption } from '@/shared/map-provider';
import { $t } from '@/locales';

defineOptions({ name: 'MapSearchSelect' });

interface Props {
  /** 当前关联键（URL 回填时可能是字符串） */
  modelValue?: number | string | null;
  /** 关联表信息；也可直接传字段元数据，由组件自行读取 mapProvider */
  provider?: MapProviderMeta | Record<string, unknown> | null;
  /** 占位提示 */
  placeholder?: string;
  /** 禁用 */
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  provider: null,
  placeholder: '',
  disabled: false
});

const emit = defineEmits<{
  'update:modelValue': [value: number | string | undefined];
}>();

const loading = ref(false);
const options = ref<MapSearchOption[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

/** 归一关联表信息：兼容直接传 provider 或传整个字段元数据 */
const provider = computed<MapProviderMeta | null>(() => {
  const raw = props.provider as Record<string, unknown> | null | undefined;
  if (!raw) return null;
  if ('mapProvider' in raw || 'MapProvider' in raw) return readMapProvider(raw);
  return raw as MapProviderMeta;
});

/** 当前值归一为关联键 */
const selectedKey = computed(() => normalizeMapKey(props.modelValue));

/** 当前选中项：优先从已知候选里找，找不到时用编号占位，避免回显变空 */
const selectedOption = computed<MapSearchOption | undefined>(() => {
  const key = selectedKey.value;
  if (key === undefined) return undefined;
  return options.value.find(item => String(item.value) === String(key)) ?? { value: key, label: `#${key}` };
});

async function load(keyword: string) {
  seq += 1;
  const current = seq;
  if (!provider.value) {
    options.value = [];
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    const list = await searchMapOptions(provider.value, keyword);
    if (current !== seq) return;
    options.value = keepSelectedMapOption(list, selectedOption.value);
  } catch {
    // 接口不可用时保留已选项，并提示一次（避免为每个关键字重复弹窗）
    if (current === seq) options.value = selectedOption.value ? [selectedOption.value] : [];
    if (current === seq) ElMessage.warning($t('page.list.mapSearchFailed'));
  } finally {
    if (current === seq) loading.value = false;
  }
}

/** 输入防抖，避免每个字符都打后端 */
function onSearch(keyword: string) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    load((keyword ?? '').trim()).catch(() => undefined);
  }, 300);
}

function onChange(value: unknown) {
  emit('update:modelValue', normalizeMapKey(value));
}

watch(
  () => provider.value?.entity,
  () => {
    options.value = [];
    load('').catch(() => undefined);
  }
);

// 外部回填（如 URL tenantId）时补一个编号占位，首次进入即拉取候选
watch(
  () => props.modelValue,
  value => {
    const key = normalizeMapKey(value);
    if (key === undefined) return;
    if (!options.value.some(item => String(item.value) === String(key))) {
      options.value = [{ value: key, label: `#${key}` }, ...options.value];
    }
  },
  { immediate: true }
);

onMounted(() => {
  if (!options.value.length) load('').catch(() => undefined);
});

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <ElSelect
    :model-value="selectedKey"
    class="map-search-select"
    :placeholder="placeholder || $t('mapSearch.placeholder')"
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
    <ElOption v-for="item in options" :key="String(item.value)" :label="item.label" :value="item.value" />
  </ElSelect>
</template>

<style scoped>
.map-search-select {
  width: 100%;
}
</style>
