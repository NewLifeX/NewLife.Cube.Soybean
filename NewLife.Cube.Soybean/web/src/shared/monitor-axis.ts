/**
 * 监控曲线 X 轴刻度。
 *
 * 上游 `@newlifex/cube` 尚未导出该辅助，先在本仓库保留；
 * 上游提供后可删除本文件并改回共享包。
 */
import type { MonitorPoint } from '@newlifex/cube';

/** 监控曲线 X 轴刻度 */
export interface MonitorAxisTick {
  /** 时间标签 */
  label: string;
  /** 水平位置百分比（0-100），与折线采样点对齐 */
  percent: number;
}

/**
 * 构建监控曲线 X 轴刻度
 *
 * 从已有点中均匀取样，最多 count 个；percent 与 `buildMonitorChart` 的采样位置一致。
 */
export function buildMonitorAxis(points: MonitorPoint[], count = 5): MonitorAxisTick[] {
  const list = points ?? [];
  const total = list.length;
  if (total === 0) return [];

  const limit = Number.isFinite(count) && count > 0 ? Math.floor(count) : 5;
  const tickCount = Math.min(limit, total);
  if (tickCount === 1) return [{ label: list[0].label, percent: 50 }];

  const ticks: MonitorAxisTick[] = [];
  for (let i = 0; i < tickCount; i++) {
    const index = Math.round((i * (total - 1)) / (tickCount - 1));
    ticks.push({ label: list[index].label, percent: (index / (total - 1)) * 100 });
  }
  return ticks;
}
