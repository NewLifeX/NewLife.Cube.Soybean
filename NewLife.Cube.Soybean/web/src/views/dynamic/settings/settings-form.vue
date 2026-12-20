<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { FieldMapping, PageMeta } from '@newlifex/cube';
import type { FormInstance, FormRules } from 'element-plus';
import { resolveWidgets } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useSiteStore } from '@/store/modules/site';
import { registerAiFillTarget } from '@/shared/ai-fill';
import { groupFieldsByCategory } from '@/shared/field-groups';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';
import { getRowValue } from '../shared';

defineOptions({ name: 'SettingsForm' });

interface Props {
  /** 控制器名，如 Core、Cube */
  controller: string;
  /** 当前配置页的 /meta 载荷 */
  meta?: PageMeta;
}

const props = defineProps<Props>();

const apiPrefix = computed(() => `/Admin/${props.controller}`);
const siteStore = useSiteStore();
const fields = computed<FieldMapping[]>(() => {
  const form = props.meta?.editForm ?? props.meta?.addForm ?? [];
  return resolveWidgets(form.filter(field => !field.primaryKey && !field.readOnly));
});
const groups = computed(() => groupFieldsByCategory(fields.value, item => item.field.category));
const activeTab = ref('0');

const loading = ref(false);
const saving = ref(false);
const loaded = ref(false);
const error = ref(false);
// 控件类型由字段元数据决定（文本/数字/布尔/数组），统一用宽松类型承载
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = ref<Record<string, any>>({});
const savedModel = ref<Record<string, unknown>>({});
const formRef = ref<FormInstance>();

function cloneModel(source: Record<string, unknown>) {
  return JSON.parse(JSON.stringify(source ?? {})) as Record<string, unknown>;
}

/** 当前编辑值与上次加载/保存成功的快照是否不同（归一化后比较） */
const dirty = computed(() => {
  if (!loaded.value) return false;
  return fields.value.some(
    item =>
      JSON.stringify(model.value[item.field.name] ?? null) !==
      JSON.stringify(savedModel.value[item.field.name] ?? null)
  );
});

const rules = computed<FormRules>(() => {
  const result: FormRules = {};
  for (const item of fields.value) {
    if (item.field.required !== true || item.widget === 'switch') continue;
    result[item.field.name] = [
      {
        required: true,
        message: $t('page.form.required', { label: fieldLabel(item) }),
        trigger: ['select', 'lov', 'lovMulti'].includes(item.widget) ? 'change' : 'blur'
      }
    ];
  }
  return result;
});

const wideWidgets = new Set(['textarea', 'html', 'markdown', 'json', 'code']);

function fieldLabel(item: FieldMapping) {
  return item.field.displayName || item.field.header || item.field.name;
}

function tabLabel(category: string) {
  return category || $t('page.form.basicInfo');
}

function isWide(item: FieldMapping) {
  return wideWidgets.has(item.widget);
}

/** 后端枚举允许空字符串表示「自动/默认」时，空串是合法选项，不能当作未选中 */
function hasEmptyOption(item: FieldMapping) {
  const source = item.field.dataSource;
  return !!source && Object.hasOwn(source, '');
}

function emptyValuesOf(item: FieldMapping) {
  return hasEmptyOption(item) ? [null, undefined] : undefined;
}

function optionsOf(item: FieldMapping) {
  if (!item.field.dataSource) return [];
  return Object.entries(item.field.dataSource).map(([value, text]) => ({ value, label: String(text) }));
}

function isDropdown(item: FieldMapping) {
  return ['select', 'lov', 'lovMulti'].includes(item.widget) && optionsOf(item).length > 0;
}

/** 记录值 → 控件值 */
function normalizeForControl(item: FieldMapping, raw: unknown): unknown {
  if (raw === null || raw === undefined) {
    if (item.widget === 'switch') return false;
    if (item.widget === 'number') return undefined;
    return '';
  }
  switch (item.widget) {
    case 'switch':
      return Boolean(raw);
    case 'number': {
      const num = Number(raw);
      return Number.isNaN(num) ? undefined : num;
    }
    case 'date':
      return String(raw).slice(0, 10);
    case 'datetime':
      return String(raw).slice(0, 19).replace(' ', 'T');
    case 'time': {
      const text = String(raw);
      return text.length > 8 ? text.slice(-8) : text;
    }
    case 'select':
    case 'lov':
      return String(raw);
    default:
      return String(raw);
  }
}

/** 控件值 → 提交值 */
function serializeValue(item: FieldMapping, value: unknown): unknown {
  if (item.widget === 'switch') return value === true;
  if (item.widget === 'number') return typeof value === 'number' ? value : undefined;
  if (item.widget === 'select' || item.widget === 'lov') {
    if (value === undefined || value === null || value === '') {
      // 有空值选项时显式提交空串（如界面语言=自动），否则视为未修改
      return hasEmptyOption(item) ? '' : undefined;
    }
    // 枚举与数值字典需按数字提交，字符串字段保持原样
    const typeName = (item.field.typeName || '').toLowerCase();
    return typeName !== 'string' && /^-?\d+$/.test(String(value)) ? Number(value) : String(value);
  }
  if (value === undefined || value === null) return undefined;
  return value;
}

async function load() {
  loading.value = true;
  error.value = false;
  loaded.value = false;
  try {
    const res = await cubeApi.client.get(apiPrefix.value);
    const payload = getFieldValue(res, 'data') ?? {};
    const data = (getFieldValue(payload, 'data') ?? payload) as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    for (const item of fields.value) {
      next[item.field.name] = normalizeForControl(item, getRowValue(data, item.field.name));
    }
    model.value = next;
    savedModel.value = cloneModel(next);
    loaded.value = true;
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (saving.value) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    const payload: Record<string, unknown> = {};
    for (const item of fields.value) {
      const value = serializeValue(item, model.value[item.field.name]);
      if (value !== undefined) payload[item.field.name] = value;
    }
    await cubeApi.client.put(apiPrefix.value, payload);
    // 魔方设置含站点名称/Logo 等品牌项，保存后刷新站点配置，登录页与侧栏即时生效
    if (props.controller === 'Cube') await siteStore.refresh();
    savedModel.value = cloneModel(model.value);
    ElMessage.success($t('settingsCenter.saveSuccess'));
  } catch {
    // 请求层已提示错误
  } finally {
    saving.value = false;
  }
}

/** 恢复到上次加载/保存成功的值，不重新请求接口 */
function restoreSaved() {
  if (!dirty.value || saving.value) return;
  model.value = cloneModel(savedModel.value);
}

onMounted(load);

/** AI 填表注册的注销函数：配置页卸载或加载失败时注销 */
let unregisterAiFill: (() => void) | null = null;

watch(loaded, value => {
  unregisterAiFill?.();
  unregisterAiFill = null;
  if (!value) return;

  unregisterAiFill = registerAiFillTarget(values => {
    for (const [key, raw] of Object.entries(values)) {
      const item = fields.value.find(field => field.field.name === key);
      if (item) model.value[key] = normalizeForControl(item, raw);
    }
  });
});

onUnmounted(() => {
  unregisterAiFill?.();
  unregisterAiFill = null;
});
</script>

<template>
  <ElCard v-loading="loading" shadow="never" class="settings-form-card">
    <div v-if="error" class="settings-form__unavailable">{{ $t('settingsCenter.unavailable') }}</div>
    <template v-else-if="loaded">
      <ElForm ref="formRef" :model="model" :rules="rules" label-width="150px" label-position="right" class="settings-form">
        <ElTabs v-model="activeTab" :class="{ 'settings-form__tabs--plain': groups.length <= 1 }">
          <ElTabPane
            v-for="(group, groupIndex) in groups"
            :key="group.category"
            :label="tabLabel(group.category)"
            :name="String(groupIndex)"
          >
            <div class="settings-form__grid">
              <ElFormItem
                v-for="item in group.fields"
                :key="item.field.name"
                :label="fieldLabel(item)"
                :class="{ 'settings-form__item--wide': isWide(item) }"
              >
                <ElInput
                  v-if="item.widget === 'password'"
                  v-model="model[item.field.name]"
                  type="password"
                  show-password
                  autocomplete="new-password"
                  :placeholder="item.field.description"
                />
                <ElInput
                  v-else-if="isWide(item)"
                  v-model="model[item.field.name]"
                  type="textarea"
                  :rows="3"
                  :placeholder="item.field.description"
                />
                <ElInputNumber
                  v-else-if="item.widget === 'number'"
                  v-model="model[item.field.name]"
                  class="w-full"
                  controls-position="right"
                />
                <ElSwitch v-else-if="item.widget === 'switch'" v-model="model[item.field.name]" />
                <ElDatePicker
                  v-else-if="item.widget === 'date'"
                  v-model="model[item.field.name]"
                  type="date"
                  value-format="YYYY-MM-DD"
                  class="w-full"
                />
                <ElDatePicker
                  v-else-if="item.widget === 'datetime'"
                  v-model="model[item.field.name]"
                  type="datetime"
                  value-format="YYYY-MM-DDTHH:mm:ss"
                  class="w-full"
                />
                <ElTimePicker
                  v-else-if="item.widget === 'time'"
                  v-model="model[item.field.name]"
                  value-format="HH:mm:ss"
                  class="w-full"
                />
                <ElSelect
                  v-else-if="isDropdown(item)"
                  v-model="model[item.field.name]"
                  :empty-values="emptyValuesOf(item)"
                  filterable
                  clearable
                  class="w-full"
                >
                  <ElOption
                    v-for="option in optionsOf(item)"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </ElSelect>
                <ElInput
                  v-else
                  v-model="model[item.field.name]"
                  :placeholder="item.field.description || item.field.name"
                />
              </ElFormItem>
            </div>
          </ElTabPane>
        </ElTabs>
      </ElForm>

      <div class="settings-form__footer">
        <span class="settings-form__state" :class="{ 'is-dirty': dirty }" data-testid="settings-dirty-state">
          {{ $t(dirty ? 'settingsCenter.unsaved' : 'settingsCenter.saved') }}
        </span>
        <div class="settings-form__actions">
          <ElButton :disabled="!dirty || saving" @click="restoreSaved">{{ $t('settingsCenter.restore') }}</ElButton>
          <ElButton type="primary" :loading="saving" @click="save">{{ $t('settingsCenter.save') }}</ElButton>
        </div>
      </div>
    </template>
  </ElCard>
</template>

<style scoped>
.settings-form-card {
  min-height: 240px;
}

.settings-form {
  max-width: 1080px;
}

.settings-form__tabs--plain :deep(.el-tabs__header) {
  display: none;
}

.settings-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

@media (max-width: 900px) {
  .settings-form__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.settings-form__item--wide {
  grid-column: 1 / -1;
}

.settings-form__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.settings-form__state {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.settings-form__state.is-dirty {
  color: var(--el-color-warning);
  font-weight: 600;
}

.settings-form__actions {
  display: flex;
  gap: 8px;
}

.settings-form__unavailable {
  padding: 48px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
