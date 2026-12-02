<script setup lang="ts">
import { computed } from 'vue';
import { $t } from '@/locales';

defineOptions({ name: 'TimeSpanInput' });

interface Props {
  /** 存储值（整数/小数） */
  modelValue?: number;
  /** 存储单位：milliseconds/seconds/minutes/hours */
  unit?: 'milliseconds' | 'seconds' | 'minutes' | 'hours';
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: 0,
  unit: 'seconds'
});

const emit = defineEmits<{
  'update:modelValue': [value: number];
}>();

const UNIT_SECONDS: Record<string, number> = {
  milliseconds: 0.001,
  seconds: 1,
  minutes: 60,
  hours: 3600
};

const totalSeconds = computed(() => Number(props.modelValue || 0) * (UNIT_SECONDS[props.unit] ?? 1));
const hours = computed(() => Math.floor(totalSeconds.value / 3600));
const minutes = computed(() => Math.floor((totalSeconds.value % 3600) / 60));
const seconds = computed(() => {
  const value = totalSeconds.value % 60;
  return props.unit === 'milliseconds' ? Math.round(value * 1000) / 1000 : Math.floor(value);
});

function update(h: number, m: number, s: number) {
  const secondsTotal = Math.max(0, h || 0) * 3600 + Math.max(0, m || 0) * 60 + Math.max(0, s || 0);
  const factor = UNIT_SECONDS[props.unit] ?? 1;
  emit('update:modelValue', Math.round(secondsTotal / factor));
}
</script>

<template>
  <div class="time-span">
    <ElInputNumber
      :model-value="hours"
      :min="0"
      :controls="false"
      class="time-span__part"
      @update:model-value="value => update(Number(value), minutes, seconds)"
    />
    <span class="time-span__unit">{{ $t('page.form.timeSpanHours') }}</span>
    <ElInputNumber
      :model-value="minutes"
      :min="0"
      :max="59"
      :controls="false"
      class="time-span__part"
      @update:model-value="value => update(hours, Number(value), seconds)"
    />
    <span class="time-span__unit">{{ $t('page.form.timeSpanMinutes') }}</span>
    <ElInputNumber
      :model-value="seconds"
      :min="0"
      :max="59.999"
      :precision="unit === 'milliseconds' ? 3 : 0"
      :controls="false"
      class="time-span__part"
      @update:model-value="value => update(hours, minutes, Number(value))"
    />
    <span class="time-span__unit">{{ $t('page.form.timeSpanSeconds') }}</span>
  </div>
</template>

<style scoped>
.time-span {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.time-span__part {
  width: 72px;
}

.time-span__unit {
  margin-right: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
