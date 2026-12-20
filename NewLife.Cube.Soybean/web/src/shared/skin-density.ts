import { computed, ref, watchEffect } from 'vue';
import { localStg } from '@/utils/storage';

/**
 * 界面密度（用户本机偏好）。
 *
 * - comfortable：舒适（默认）；
 * - compact：紧凑，表格行高与控件间距更小，一屏容纳更多数据。
 * 密度独立于主题、明暗与布局，切换主题不会改变密度。
 */
export type SkinDensity = 'comfortable' | 'compact';

export const SKIN_DENSITY_KEY = 'cubeDensity';
export const DEFAULT_SKIN_DENSITY: SkinDensity = 'comfortable';

function readSkinDensity(): SkinDensity {
  try {
    return localStg.get('cubeDensity') === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return DEFAULT_SKIN_DENSITY;
  }
}

const skinDensity = ref<SkinDensity>(readSkinDensity());
let initialized = false;

function applySkinDensity(value: SkinDensity) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.skinDensity = value;
}

/** 应用启动时调用，确保首帧前密度属性已写入根元素 */
export function initSkinDensity(): void {
  if (initialized) return;
  initialized = true;
  watchEffect(() => {
    applySkinDensity(skinDensity.value);
    try {
      localStg.set('cubeDensity', skinDensity.value);
    } catch {
      // 存储不可用时只在本次会话生效
    }
  });
}

/** 设置密度（供主题抽屉与“恢复默认”调用） */
export function setSkinDensity(value: SkinDensity): void {
  skinDensity.value = value === 'compact' ? 'compact' : 'comfortable';
}

/** 界面密度组合式函数 */
export function useSkinDensity() {
  const elSize = computed<'small' | 'default'>(() => (skinDensity.value === 'compact' ? 'small' : 'default'));

  return { skinDensity, elSize, setSkinDensity };
}
