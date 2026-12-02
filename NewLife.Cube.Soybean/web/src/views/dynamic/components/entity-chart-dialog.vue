<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { $t } from '@/locales';

defineOptions({ name: 'EntityChartDialog' });

interface Props {
  /** 是否可见 */
  modelValue: boolean;
  /** 页面标题 */
  title?: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

const charts = defineModel<unknown[]>('charts', { default: () => [] });

const containers = ref<HTMLElement[]>([]);
let instances: echarts.ECharts[] = [];

function dispose() {
  instances.forEach(chart => chart.dispose());
  instances = [];
}

async function render() {
  await nextTick();
  dispose();
  containers.value.forEach((element, index) => {
    const option = charts.value[index];
    if (!element || !option || typeof option !== 'object') return;
    try {
      const chart = echarts.init(element);
      chart.setOption(option as echarts.EChartsOption);
      instances.push(chart);
    } catch {
      // 单个图表配置非法时跳过，不影响其余图表
    }
  });
}

function resize() {
  instances.forEach(chart => chart.resize());
}

watch(
  () => props.modelValue,
  visible => {
    if (visible) {
      window.addEventListener('resize', resize);
      render();
    } else {
      window.removeEventListener('resize', resize);
      dispose();
    }
  }
);

watch(charts, () => {
  if (props.modelValue) render();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  dispose();
});
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    :title="title || $t('page.list.chart')"
    width="860px"
    top="6vh"
    append-to-body
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="!charts.length" class="py-24px">
      <ElEmpty :description="$t('page.list.chartEmpty')" />
    </div>
    <div v-else class="chart-grid">
      <div
        v-for="(_, index) in charts"
        :key="index"
        :ref="element => { if (element) containers[index] = element as HTMLElement }"
        class="chart-panel"
        :class="{ 'chart-panel--full': index === 0 }"
      />
    </div>
  </ElDialog>
</template>

<style scoped>
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.chart-panel {
  width: 100%;
  height: 320px;
}

.chart-panel--full {
  grid-column: 1 / -1;
  height: 380px;
}

@media (max-width: 768px) {
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
</style>
