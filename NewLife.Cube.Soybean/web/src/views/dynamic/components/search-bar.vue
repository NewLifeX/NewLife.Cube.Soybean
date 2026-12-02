<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { buildSearchControl, dictValueOf, type SearchControl } from '../shared';
import { buildSearchParams } from '@/shared/query';
import { cubeApi } from '@/api/cube';
import { $t } from '@/locales';

defineOptions({ name: 'DynamicSearchBar' });

interface Props {
  controls: SearchControl[];
  loading?: boolean;
}

const props = withDefaults(defineProps<Props>(), { loading: false });

const emit = defineEmits<{
  search: [params: Record<string, unknown>];
  reset: [];
}>();

// Element Plus 组件的 v-model 需要具体类型，模板里无法写断言，这里放宽为 any
const model = reactive<Record<string, any>>({});

/** 折叠时保留前 3 个搜索条件，其余条件展开后显示 */
const COLLAPSED_COUNT = 3;
const expanded = ref(false);
const collapsible = computed(() => props.controls.length > COLLAPSED_COUNT);
const visibleControls = computed(() => (expanded.value ? props.controls : props.controls.slice(0, COLLAPSED_COUNT)));

function resetModel() {
  Object.keys(model).forEach(key => {
    delete model[key];
  });
}

function toParams() {
  return buildSearchParams(
    model,
    props.controls.map(control => ({
      name: control.field.name,
      kind: control.kind === 'date' || control.kind === 'datetime' ? 'range' : control.kind,
      key: control.key,
      endKey: control.endKey
    }))
  );
}

function handleSearch() {
  emit('search', toParams());
}

function handleReset() {
  resetModel();
  emit('reset');
}

watch(
  () => props.controls,
  () => resetModel()
);

function optionsOf(control: SearchControl) {
  if (control.field.dataSource) {
    return Object.entries(control.field.dataSource).map(([key, label]) => ({
      label: String(label),
      value: dictValueOf(key)
    }));
  }
  const code = control.field.lovCode;
  return (code && lovOptions.value[code]) || [];
}

/** 远程值集下拉选项（搜索字段带 lovCode 且无本地数据字典时） */
const lovOptions = ref<Record<string, Array<{ label: string; value: string }>>>({});

async function loadLovOptions() {
  const codes = [
    ...new Set(
      props.controls
        .filter(control => control.field.lovCode && !control.field.dataSource)
        .map(control => control.field.lovCode as string)
    )
  ].filter(code => !lovOptions.value[code]);
  if (!codes.length) return;

  try {
    const res = await cubeApi.page.lookup(codes.join(','));
    const dict = (res.data ?? {}) as Record<string, Array<Record<string, unknown>>>;
    const next = { ...lovOptions.value };
    Object.entries(dict).forEach(([code, rows]) => {
      next[code] = (rows ?? []).map(row => ({
        value: String(row.value ?? row.id ?? row.key ?? ''),
        label: String(row.text ?? row.name ?? row.label ?? row.value ?? '')
      }));
    });
    lovOptions.value = next;
  } catch {
    // 值集不可用时退回文本输入
  }
}

onMounted(loadLovOptions);
</script>

<template>
  <ElForm class="dynamic-search" :model="model" @submit.prevent="handleSearch">
    <div class="dynamic-search__body" :class="{ 'is-collapsed': collapsible && !expanded }">
      <div v-for="control in visibleControls" :key="control.key" class="dynamic-search__item">
        <ElFormItem :label="control.field.displayName || control.field.name">
          <ElInput
            v-if="control.kind === 'keyword' || control.kind === 'text'"
            v-model="model[control.key]"
            :placeholder="control.kind === 'keyword' ? $t('page.search.keywordPlaceholder') : control.field.description || `请输入${control.field.displayName || control.field.name}`"
            clearable
            @keyup.enter="handleSearch"
          />
          <ElInputNumber
            v-else-if="control.kind === 'number'"
            v-model="model[control.key]"
            class="w-full"
            controls-position="right"
          />
          <ElSwitch v-else-if="control.kind === 'fileExists'" v-model="model[control.key]" />
          <ElDatePicker
            v-else-if="control.kind === 'range' || control.kind === 'dateRange' || control.kind === 'date' || control.kind === 'datetime'"
            v-model="model[control.key]"
            :type="
              control.kind === 'range' || control.kind === 'dateRange'
                ? control.kind === 'dateRange'
                  ? 'daterange'
                  : 'datetimerange'
                : control.kind === 'date'
                  ? 'date'
                  : 'datetime'
            "
            class="w-full"
            :value-format="control.kind === 'date' || control.kind === 'dateRange' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss'"
            :start-placeholder="$t('page.search.startTime')"
            :end-placeholder="$t('page.search.endTime')"
          />
          <ElSelect
            v-else-if="control.kind === 'select' || control.kind === 'lov'"
            v-model="model[control.key]"
            class="w-full"
            clearable
            :placeholder="$t('page.search.all')"
          >
            <ElOption
              v-for="option in optionsOf(control)"
              :key="String(option.value)"
              :label="option.label"
              :value="option.value"
            />
          </ElSelect>
          <ElInput v-else v-model="model[control.key]" clearable @keyup.enter="handleSearch" />
        </ElFormItem>
      </div>
      <div class="dynamic-search__actions">
        <ElFormItem label=" ">
          <ElButton type="primary" :loading="loading" @click="handleSearch">{{ $t('page.search.query') }}</ElButton>
          <ElButton @click="handleReset">{{ $t('page.search.reset') }}</ElButton>
          <ElButton v-if="collapsible" text @click="expanded = !expanded">
            {{ expanded ? $t('page.search.collapse') : $t('page.search.expand') }}
            <SvgIcon :icon="expanded ? 'mdi:chevron-up' : 'mdi:chevron-down'" class="ml-4px text-icon" />
          </ElButton>
        </ElFormItem>
      </div>
    </div>
  </ElForm>
</template>

<style scoped>
.dynamic-search {
  padding-top: 8px;
}

.dynamic-search :deep(.el-form-item) {
  margin-bottom: 12px;
}

.dynamic-search :deep(.el-form-item__label) {
  white-space: nowrap;
}

/* 折叠时 3 个条件 + 操作按钮共处一行；展开后条件按容器宽度自动换行 */
.dynamic-search__body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0 12px;
}

.dynamic-search__item {
  min-width: 0;
  flex: 1 1 220px;
}

/* 收缩态固定一行：3 个条件等分剩余宽度 */
.dynamic-search__body.is-collapsed {
  flex-wrap: nowrap;
}

.dynamic-search__body.is-collapsed .dynamic-search__item {
  flex: 1 1 0;
}

.dynamic-search__actions {
  flex: 0 0 auto;
  margin-left: auto;
}
</style>
