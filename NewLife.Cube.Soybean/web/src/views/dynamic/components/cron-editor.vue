<script setup lang="ts">
/**
 * Cron 表达式编辑器（对齐 SPA-34r，基准 `NewLife.Cube.Vue/web/core/components/CronEditor.vue`）
 *
 * 后端把 Cron 字段标记为 `itemType=cron`，表单渲染器直接复用本组件。
 * 三层叠加：常用模板一键套用、六段（秒 分 时 日 月 周）分段输入、当前表达式的人话预览。
 * 星期允许英文缩写（MON 等），提交前统一替换为数字；段数不足时给出提示。
 */
import { computed, ref, watch } from 'vue';
import {
  CRON_PRESETS,
  CRON_SEGMENTS,
  CRON_SEGMENT_RANGES,
  cronSegmentCount,
  describeCron,
  isCompleteCron,
  joinCron,
  normalizeCronWeek,
  splitCron
} from '@/shared/cron';
import { $t } from '@/locales';

defineOptions({ name: 'CronEditor' });

interface Props {
  /** 当前表达式 */
  modelValue?: string | null;
  /** 禁用 */
  disabled?: boolean;
  /** 原始表达式输入框占位 */
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  disabled: false,
  placeholder: ''
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

/** 本地编辑态：与父级双向同步，输入过程中不打断用户 */
const text = ref('');

/** 是否六段完整 */
const complete = computed(() => isCompleteCron(text.value));

/** 当前段数（少于 6 时用于提示） */
const segmentCount = computed(() => cronSegmentCount(text.value));

/** 每段的展示值 */
const segments = computed(() => splitCron(text.value));

/** 人话预览：把片段翻成当前语言后拼接 */
const summary = computed(() => {
  if (!complete.value) return '';
  return describeCron(text.value)
    .map(part => $t(part.key as never, (part.params ?? {}) as never))
    .join($t('cron.joiner'));
});

watch(
  () => props.modelValue,
  value => {
    const next = value ?? '';
    if (next !== text.value) text.value = next;
  },
  { immediate: true }
);

/** 提交：归一星期缩写后回写 */
function commit(value: string) {
  const next = normalizeCronWeek(value.trim());
  text.value = next;
  emit('update:modelValue', next);
}

/** 单段修改：补 `*` 后重新拼接 */
function onSegmentInput(index: number, value: string) {
  const parts = [...segments.value];
  parts[index] = value.trim() || '*';
  commit(joinCron(parts));
}

/** 套用模板 */
function applyPreset(value: string) {
  if (props.disabled) return;
  commit(value);
}

/** 模板是否即当前表达式 */
function isActivePreset(value: string) {
  return normalizeCronWeek(text.value.trim()) === value;
}

/** 段名 i18n 词条（用于每段左侧标签） */
function segmentLabel(index: number) {
  return $t(`cron.seg.${CRON_SEGMENTS[index]}` as never);
}
</script>

<template>
  <div class="cron-editor" :class="{ 'is-disabled': disabled }">
    <!-- 常用模板一键套用 -->
    <div class="cron-presets">
      <ElTag
        v-for="preset in CRON_PRESETS"
        :key="preset.value"
        class="cron-preset"
        :type="isActivePreset(preset.value) ? 'primary' : 'info'"
        :effect="isActivePreset(preset.value) ? 'dark' : 'plain'"
        :disable-transitions="true"
        @click="applyPreset(preset.value)"
      >
        {{ $t(preset.key as never) }}
      </ElTag>
    </div>

    <!-- 六段分段输入 -->
    <div class="cron-segments">
      <div v-for="(name, index) in CRON_SEGMENTS" :key="name" class="cron-segment">
        <label>{{ segmentLabel(index) }}</label>
        <ElInput
          :model-value="segments[index]"
          :disabled="disabled"
          :placeholder="CRON_SEGMENT_RANGES[name]"
          size="small"
          @change="(value: string) => onSegmentInput(index, value)"
        />
      </div>
    </div>

    <!-- 原始表达式（可直接粘贴，提交时归一星期） -->
    <ElInput
      :model-value="text"
      :disabled="disabled"
      :placeholder="placeholder || $t('cron.placeholder')"
      class="cron-raw"
      @change="(value: string) => commit(value)"
    >
      <template #prepend>{{ $t('cron.expression') }}</template>
    </ElInput>

    <!-- 人话预览 / 段数不足提示 -->
    <p v-if="summary" class="cron-summary">{{ summary }}</p>
    <ElAlert
      v-else-if="text && !complete"
      :title="$t('cron.incomplete', { count: segmentCount })"
      type="warning"
      show-icon
      :closable="false"
    />
  </div>
</template>

<style scoped>
.cron-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.cron-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cron-preset {
  cursor: pointer;
}

.cron-segments {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

.cron-segment {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cron-segment label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.cron-raw {
  max-width: 100%;
}

.cron-summary {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.is-disabled .cron-preset {
  cursor: not-allowed;
  opacity: 0.6;
}

@media (max-width: 720px) {
  .cron-segments {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
