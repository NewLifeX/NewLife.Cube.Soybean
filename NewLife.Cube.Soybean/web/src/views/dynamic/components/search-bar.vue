<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { cubeApi } from '@/api/cube';
import { buildSearchParams, mapUrlParamsToSearchValues } from '@/shared/query';
import { $t } from '@/locales';
import { type SearchControl, dictValueOf } from '../shared';
import AreaSelect from './area-select.vue';
import MapSearchSelect from './map-search-select.vue';
import TimeSpanInput from './time-span-input.vue';
import UserSearchSelect from './user-search-select.vue';

defineOptions({ name: 'DynamicSearchBar' });

interface Props {
  controls: SearchControl[];
  loading?: boolean;
  /** URL 查询参数回填（如 UserNav 的 ?userId=） */
  initialQuery?: Record<string, unknown>;
}

const props = withDefaults(defineProps<Props>(), { loading: false });

const emit = defineEmits<{
  search: [params: Record<string, unknown>];
  reset: [];
}>();

// Element Plus 组件的 v-model 需要具体类型，模板里无法写断言，这里放宽为 any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = reactive<Record<string, any>>({});

/** 关键字是独立查询项：固定在查询按钮左侧、无标签，不参与折叠计数 */
const keywordControl = computed(() => props.controls.find(control => control.kind === 'keyword'));
/** 普通搜索条件（不含关键字与不渲染项） */
const conditionControls = computed(() =>
  props.controls.filter(control => control.kind !== 'keyword' && control.kind !== 'hidden')
);

/** 折叠时保留前 3 个搜索条件，其余条件展开后显示 */
const COLLAPSED_COUNT = 3;
const expanded = ref(false);
const collapsible = computed(() => conditionControls.value.length > COLLAPSED_COUNT);
const visibleControls = computed(() =>
  expanded.value ? conditionControls.value : conditionControls.value.slice(0, COLLAPSED_COUNT)
);

/**
 * 隐藏折叠中、当前已有取值的条件。
 *
 * 从 URL 带参进入（如租户关系 `?tenantId=2`）时，被折叠的条件仍要展示，
 * 否则用户看不到生效中的过滤条件。
 */
function isActiveHidden(control: SearchControl) {
  const value = model[control.key];
  if (Array.isArray(value)) return value.some(item => item !== undefined && item !== null && item !== '');
  return value !== undefined && value !== null && value !== '';
}

/** 实际渲染的条件：折叠区间内的全部 + 折叠外但有取值的 */
const renderedControls = computed(() => {
  if (expanded.value) return conditionControls.value;
  const shown = visibleControls.value;
  const rest = conditionControls.value.filter(control => !shown.includes(control) && isActiveHidden(control));
  return [...shown, ...rest];
});

/** 布尔搜索固定选项：全部/是/否 */
const boolOptions = computed(() => [
  { label: $t('page.search.all'), value: '' },
  { label: $t('page.search.boolYes'), value: 1 },
  { label: $t('page.search.boolNo'), value: 0 }
]);

const RANGE_KINDS = new Set(['range', 'dateRange', 'datetimeRange', 'numberRange', 'timeSpanRange']);

function resetModel() {
  Object.keys(model).forEach(key => {
    delete model[key];
  });
  ensureRangeModels();
}

/** 区间控件需要数组容器，否则 v-model 写入下标会报错 */
function ensureRangeModels() {
  props.controls.forEach(control => {
    if (!RANGE_KINDS.has(control.kind)) return;
    if (!Array.isArray(model[control.key])) model[control.key] = [];
  });
}

function toParams() {
  const values = { ...model };
  // 用户选择器提交数字编号；URL 回填的值可能是字符串，统一归一
  props.controls.forEach(control => {
    if (control.kind !== 'user') return;
    const id = Number(values[control.key]);
    values[control.key] = Number.isFinite(id) && id > 0 ? id : undefined;
  });

  return buildSearchParams(
    values,
    props.controls.map(control => ({
      name: control.field.name,
      kind: control.kind,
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
  applyInitialQuery();
  emit('reset');
}

/** 把 URL 查询参数回填到搜索表单，保持 UserNav 等深链过滤在界面上可见 */
function applyInitialQuery() {
  if (!props.initialQuery) return;
  const values = mapUrlParamsToSearchValues(
    props.initialQuery,
    props.controls.map(control => ({
      name: control.field.name,
      kind: control.kind,
      key: control.key,
      endKey: control.endKey
    }))
  );
  Object.assign(model, values);
}

watch(
  () => props.controls,
  () => {
    resetModel();
    applyInitialQuery();
    loadLovOptions();
  },
  { immediate: true }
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

/** 区间控件的日期类型 */
function datePickerType(control: SearchControl) {
  return control.kind === 'dateRange' ? 'daterange' : 'datetimerange';
}

/** 区间控件的值格式 */
function dateValueFormat(control: SearchControl) {
  return control.kind === 'dateRange' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss';
}

/** 时长区间单位（与表单控件一致） */
function timeSpanUnit(control: SearchControl) {
  const unit = control.field.props?.unit;
  return unit === 'milliseconds' || unit === 'minutes' || unit === 'hours' ? unit : 'seconds';
}

/** 是否多选下拉 */
function isMulti(control: SearchControl) {
  return control.kind === 'multiSelect' || control.kind === 'lovMulti';
}

/** 是否下拉 */
function isSelect(control: SearchControl) {
  return ['select', 'multiSelect', 'lov', 'lovMulti', 'bool'].includes(control.kind);
}

function isRange(control: SearchControl) {
  return RANGE_KINDS.has(control.kind);
}

onMounted(loadLovOptions);

// 搜索字段变化后重新拉取值集（切换实体时）
watch(() => props.controls, loadLovOptions);
</script>

<template>
  <ElForm class="dynamic-search" :model="model" @submit.prevent="handleSearch">
    <div class="dynamic-search__body" :class="{ 'is-collapsed': collapsible && !expanded }">
      <div v-for="control in renderedControls" :key="control.key" class="dynamic-search__item">
        <ElFormItem :label="control.field.displayName || control.field.name">
          <ElInput
            v-if="control.kind === 'keyword' || control.kind === 'text'"
            v-model="model[control.key]"
            :placeholder="
              control.kind === 'keyword'
                ? $t('page.search.keywordPlaceholder')
                : control.field.description || `请输入${control.field.displayName || control.field.name}`
            "
            clearable
            @keyup.enter="handleSearch"
          />
          <ElInputNumber
            v-else-if="control.kind === 'number'"
            v-model="model[control.key]"
            class="w-full"
            controls-position="right"
          />
          <div v-else-if="control.kind === 'numberRange'" class="search-range">
            <ElInputNumber
              v-model="model[control.key][0]"
              :controls="false"
              :placeholder="$t('page.search.rangeStart')"
              class="search-range__part"
            />
            <span class="search-range__sep">~</span>
            <ElInputNumber
              v-model="model[control.key][1]"
              :controls="false"
              :placeholder="$t('page.search.rangeEnd')"
              class="search-range__part"
            />
          </div>
          <div v-else-if="control.kind === 'timeSpanRange'" class="search-range">
            <TimeSpanInput v-model="model[control.key][0]" :unit="timeSpanUnit(control)" class="search-range__part" />
            <span class="search-range__sep">~</span>
            <TimeSpanInput v-model="model[control.key][1]" :unit="timeSpanUnit(control)" class="search-range__part" />
          </div>
          <ElSelect
            v-else-if="control.kind === 'bool'"
            v-model="model[control.key]"
            class="w-full"
            clearable
            :placeholder="$t('page.search.all')"
          >
            <ElOption
              v-for="option in boolOptions"
              :key="String(option.value)"
              :label="option.label"
              :value="option.value"
            />
          </ElSelect>
          <ElSelect
            v-else-if="isSelect(control)"
            v-model="model[control.key]"
            class="w-full"
            :multiple="isMulti(control)"
            collapse-tags
            collapse-tags-tooltip
            clearable
            filterable
            :placeholder="$t('page.search.all')"
          >
            <ElOption
              v-for="option in optionsOf(control)"
              :key="String(option.value)"
              :label="option.label"
              :value="option.value"
            />
          </ElSelect>
          <UserSearchSelect
            v-else-if="control.kind === 'user'"
            v-model="model[control.key]"
            :placeholder="control.field.description || undefined"
          />
          <MapSearchSelect
            v-else-if="control.kind === 'map'"
            v-model="model[control.key]"
            :provider="control.field as unknown as Record<string, unknown>"
            :placeholder="control.field.description || undefined"
          />
          <AreaSelect
            v-else-if="control.kind === 'area'"
            v-model="model[control.key]"
            :level="Number(control.field.props?.level) || 3"
            :placeholder="$t('page.search.all')"
          />
          <ElDatePicker
            v-else-if="isRange(control)"
            v-model="model[control.key]"
            :type="datePickerType(control)"
            class="w-full"
            :value-format="dateValueFormat(control)"
            :start-placeholder="$t('page.search.startTime')"
            :end-placeholder="$t('page.search.endTime')"
          />
          <ElDatePicker
            v-else-if="control.kind === 'date' || control.kind === 'datetime'"
            v-model="model[control.key]"
            :type="control.kind === 'date' ? 'date' : 'datetime'"
            class="w-full"
            :value-format="control.kind === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss'"
            :placeholder="$t('page.search.all')"
          />
          <ElSwitch
            v-else-if="control.kind === 'fileExists'"
            v-model="model[control.key]"
            :active-text="$t('page.search.fileExists')"
          />
          <ElInput v-else v-model="model[control.key]" clearable @keyup.enter="handleSearch" />
        </ElFormItem>
      </div>
      <div class="dynamic-search__actions">
        <!-- 关键字是最后一个查询项：紧邻查询按钮、无标签；只有关键字项时也显示 -->
        <ElInput
          v-if="keywordControl"
          v-model="model[keywordControl.key]"
          class="dynamic-search__keyword"
          :placeholder="$t('page.search.keywordPlaceholder')"
          clearable
          @keyup.enter="handleSearch"
        />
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
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  gap: 8px;
  margin-left: auto;
}

/* 关键字是最后一个查询项：紧邻查询按钮、无标签 */
.dynamic-search__keyword {
  width: 220px;
  min-width: 140px;
}

/* 数值/时长区间：两个输入框 + 分隔符 */
.search-range {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.search-range__part {
  flex: 1;
  min-width: 0;
}

.search-range__sep {
  flex: none;
  color: var(--el-text-color-secondary);
}

@media (max-width: 768px) {
  .dynamic-search__body.is-collapsed {
    flex-wrap: wrap;
  }

  .dynamic-search__body.is-collapsed .dynamic-search__item {
    flex: 1 1 100%;
  }

  .dynamic-search__actions {
    flex-wrap: wrap;
    width: 100%;
    margin-left: 0;
  }

  .dynamic-search__keyword {
    flex: 1 1 100%;
    width: auto;
  }
}
</style>
