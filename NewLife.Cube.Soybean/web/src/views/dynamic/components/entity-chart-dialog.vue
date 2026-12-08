<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { ensureChinaMap, ensureChinaMapName, hasMapSeries, normalizeMapOption } from '@/shared/chart-map';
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

/** 离线中国地图注册状态：GeoJSON 就绪前先渲染占位，避免 regions 报错 */
const mapReady = ref(false);

/** 当前图表是否含地图系列 */
const hasMap = computed(() => hasMapSeries(charts.value));

function dispose() {
  instances.forEach(chart => chart.dispose());
  instances = [];
}

/** 注册离线中国地图（随包发布，不请求在线地图服务） */
async function ensureMap() {
  if (mapReady.value || !hasMap.value) return;
  const ok = await ensureChinaMap((name, geo) =>
    echarts.registerMap(name, geo as Parameters<typeof echarts.registerMap>[1])
  );
  mapReady.value = ok;
}

async function render() {
  await nextTick();
  dispose();
  containers.value.forEach((element, index) => {
    const option = charts.value[index];
    if (!element || !option || typeof option !== 'object') return;
    try {
      const chart = echarts.init(element);
      chart.setOption(ensureChinaMapName(normalizeMapOption(option)) as echarts.EChartsOption);
      instances.push(chart);
    } catch {
      // 单个图表配置非法时跳过，不影响其余图表
    }
  });
}

/** 地图就绪后单独把地图图表补渲染一遍 */
async function renderMaps() {
  await nextTick();
  containers.value.forEach((element, index) => {
    const option = charts.value[index];
    if (!element || !option || typeof option !== 'object' || !hasMapSeries([option])) return;
    try {
      const chart = echarts.init(element);
      chart.setOption(ensureChinaMapName(normalizeMapOption(option)) as echarts.EChartsOption);
      instances.push(chart);
    } catch {
      // 地图数据异常时保持占位，不影响其它图表
    }
  });
}

function resize() {
  instances.forEach(chart => chart.resize());
}

watch(
  () => props.modelValue,
  async visible => {
    if (visible) {
      window.addEventListener('resize', resize);
      await ensureMap();
      await render();
    } else {
      window.removeEventListener('resize', resize);
      dispose();
    }
  }
);

watch(
  () => charts.value,
  async () => {
    if (!props.modelValue) return;
    await ensureMap();
    await render();
  }
);

watch(mapReady, async ready => {
  if (!ready || !props.modelValue) return;
  dispose();
  await renderMaps();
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
        v-for="(item, index) in charts"
        :key="index"
        class="chart-panel"
        :class="{ 'chart-panel--full': index === 0 }"
      >
        <div v-if="hasMapSeries([item]) && !mapReady" class="chart-panel__placeholder">
          <ElIcon class="is-loading"><IconEpLoading /></ElIcon>
          <span>{{ $t('page.list.chartMapLoading') }}</span>
        </div>
        <div
          v-else
          :ref="
            element => {
              if (element) containers[index] = element as HTMLElement;
            }
          "
          class="chart-panel__canvas"
        />
      </div>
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

.chart-panel__canvas {
  width: 100%;
  height: 100%;
}

.chart-panel__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  font-size: 13px;
  color: var(--el-text-color-secondary);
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
