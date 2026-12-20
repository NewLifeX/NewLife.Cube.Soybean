import { computed, effectScope, onScopeDispose, ref, toRefs, watch } from 'vue';
import type { Ref } from 'vue';
import { usePreferredColorScheme } from '@vueuse/core';
import { defineStore } from 'pinia';
import { getPaletteColorByNumber } from '@sa/color';
import { localStg } from '@/utils/storage';
import { themeSettings } from '@/theme/settings';
import {
  CUBE_THEME_FAMILY_KEY,
  DEFAULT_CUBE_THEME_FAMILY,
  getCubeThemePreset,
  isCubeThemeFamily,
  type CubeThemePreset,
  type CubeThemeSelection
} from '@/theme/families';
import { SetupStoreId } from '@/enum';
import {
  addThemeVarsToGlobal,
  createThemeToken,
  getNaiveTheme,
  initThemeSettings,
  toggleAuxiliaryColorModes,
  toggleCssDarkMode
} from './shared';

/** 存储中的主题族：内置六套之一，或手动改色后的 custom */
function readThemeFamily(): CubeThemeSelection {
  const stored = localStg.get('cubeThemeFamily');
  if (stored === 'custom' || isCubeThemeFamily(stored)) return stored;
  return DEFAULT_CUBE_THEME_FAMILY;
}

/** rgb 三元组 → CSS rgb() 字符串（theme token 的解析需要完整颜色值） */
function toCssRgb(value: string): string {
  return `rgb(${value.trim().split(/\s+/).join(', ')})`;
}

/** Theme store */
export const useThemeStore = defineStore(SetupStoreId.Theme, () => {
  const scope = effectScope();
  const osTheme = usePreferredColorScheme();

  /** Theme settings */
  const settings: Ref<App.Theme.ThemeSetting> = ref(initThemeSettings());

  /** 当前主题气质（内置六套或自定义颜色） */
  const themeFamily = ref<CubeThemeSelection>(readThemeFamily());

  /** Dark mode */
  const darkMode = computed(() => {
    if (settings.value.themeScheme === 'auto') {
      return osTheme.value === 'dark';
    }
    return settings.value.themeScheme === 'dark';
  });

  /** grayscale mode */
  const grayscaleMode = computed(() => settings.value.grayscale);

  /** colourWeakness mode */
  const colourWeaknessMode = computed(() => settings.value.colourWeakness);

  /** 当前主题气质定义；自定义颜色时为空 */
  const activeThemePreset = computed(() => {
    if (themeFamily.value === 'custom') return null;
    return getCubeThemePreset(themeFamily.value);
  });

  /** 主题气质对应的表面 token（不改布局尺寸，仅改浅/深表面与文字色） */
  const effectiveTokens = computed<App.Theme.ThemeSetting['tokens']>(() => {
    const preset = activeThemePreset.value;
    if (!preset) return settings.value.tokens;
    const { light, dark } = settings.value.tokens;
    return {
      light: {
        ...light,
        colors: {
          ...light.colors,
          layout: toCssRgb(preset.light.layout),
          container: toCssRgb(preset.light.container),
          'base-text': toCssRgb(preset.light.baseText)
        }
      },
      dark: {
        ...light,
        ...dark,
        colors: {
          ...light.colors,
          ...dark?.colors,
          layout: toCssRgb(preset.dark.layout),
          container: toCssRgb(preset.dark.container),
          'base-text': toCssRgb(preset.dark.baseText)
        }
      }
    };
  });

  /** Theme colors */
  const themeColors = computed(() => {
    const preset = activeThemePreset.value;
    if (preset) return { ...preset.palette };

    const { themeColor, otherColor, isInfoFollowPrimary } = settings.value;
    const colors: App.Theme.ThemeColor = {
      primary: themeColor,
      ...otherColor,
      info: isInfoFollowPrimary ? themeColor : otherColor.info
    };
    return colors;
  });

  /** UI theme */
  const uiTheme = computed(() => getNaiveTheme(themeColors.value, settings.value.recommendColor));

  /**
   * Settings json
   *
   * It is for copy settings
   */
  const settingsJson = computed(() => JSON.stringify(settings.value));

  /** Reset store */
  function resetStore() {
    settings.value = themeSettings;
    themeFamily.value = DEFAULT_CUBE_THEME_FAMILY;
    localStg.set(CUBE_THEME_FAMILY_KEY, DEFAULT_CUBE_THEME_FAMILY);
    applyPresetColors(getCubeThemePreset(DEFAULT_CUBE_THEME_FAMILY));
    setupThemeVarsToGlobal();
  }

  /**
   * Set theme scheme
   *
   * @param themeScheme
   */
  function setThemeScheme(themeScheme: UnionKey.ThemeScheme) {
    settings.value.themeScheme = themeScheme;
  }

  /**
   * Set grayscale value
   *
   * @param isGrayscale
   */
  function setGrayscale(isGrayscale: boolean) {
    settings.value.grayscale = isGrayscale;
  }

  /**
   * Set colourWeakness value
   *
   * @param isColourWeakness
   */
  function setColourWeakness(isColourWeakness: boolean) {
    settings.value.colourWeakness = isColourWeakness;
  }

  /** Toggle theme scheme */
  function toggleThemeScheme() {
    const themeSchemes: UnionKey.ThemeScheme[] = ['light', 'dark', 'auto'];

    const index = themeSchemes.findIndex(item => item === settings.value.themeScheme);

    const nextIndex = index === themeSchemes.length - 1 ? 0 : index + 1;

    const nextThemeScheme = themeSchemes[nextIndex];

    setThemeScheme(nextThemeScheme);
  }

  /**
   * Update theme colors
   *
   * @param key Theme color key
   * @param color Theme color
   */
  function updateThemeColors(key: App.Theme.ThemeColorKey, color: string) {
    let colorValue = color;
    if (themeFamily.value !== 'custom') {
      themeFamily.value = 'custom';
      localStg.set(CUBE_THEME_FAMILY_KEY, 'custom');
    }

    if (settings.value.recommendColor) {
      // get a color palette by provided color and color name, and use the suitable color

      colorValue = getPaletteColorByNumber(color, 500, true);
    }

    if (key === 'primary') {
      settings.value.themeColor = colorValue;
    } else {
      settings.value.otherColor[key] = colorValue;
    }
  }

  /**
   * Set theme layout
   *
   * @param mode Theme layout mode
   */
  function setThemeLayout(mode: UnionKey.ThemeLayoutMode) {
    settings.value.layout.mode = mode;
  }

  /** Setup theme vars to global */
  function setupThemeVarsToGlobal() {
    const { themeTokens, darkThemeTokens } = createThemeToken(
      themeColors.value,
      effectiveTokens.value,
      settings.value.recommendColor
    );
    addThemeVarsToGlobal(themeTokens, darkThemeTokens);
  }

  /** 把主题气质的调色板同步到主题设置，便于切回自定义颜色时从当前色继续 */
  function applyPresetColors(preset: CubeThemePreset) {
    settings.value.themeColor = preset.palette.primary;
    settings.value.otherColor = {
      info: preset.palette.info,
      success: preset.palette.success,
      warning: preset.palette.warning,
      error: preset.palette.error
    };
    settings.value.isInfoFollowPrimary = false;
  }

  /** 切换主题气质（六套之一），立即重新生成全局 CSS 变量并持久化 */
  function setThemeFamily(family: CubeThemeSelection) {
    if (family !== 'custom' && !isCubeThemeFamily(family)) return;
    themeFamily.value = family;
    localStg.set(CUBE_THEME_FAMILY_KEY, family);
    if (family !== 'custom') applyPresetColors(getCubeThemePreset(family));
    setupThemeVarsToGlobal();
  }
  /**
   * Set layout reverse horizontal mix
   *
   * @param reverse Reverse horizontal mix
   */
  function setLayoutReverseHorizontalMix(reverse: boolean) {
    settings.value.layout.reverseHorizontalMix = reverse;
  }

  /** Cache theme settings */
  function cacheThemeSettings() {
    const isProd = import.meta.env.MODE === 'prod';

    if (!isProd) return;

    localStg.set('themeSettings', settings.value);
  }

  // cache theme settings when page is closed or refreshed
  // useEventListener(window, 'beforeunload', () => {
  //   cacheThemeSettings();
  // });

  // watch store
  scope.run(() => {
    if (activeThemePreset.value) applyPresetColors(activeThemePreset.value);

    // watch dark mode
    watch(
      darkMode,
      val => {
        toggleCssDarkMode(val);
        localStg.set('darkMode', val);
      },
      { immediate: true }
    );

    watch(
      [grayscaleMode, colourWeaknessMode],
      val => {
        toggleAuxiliaryColorModes(val[0], val[1]);
      },
      { immediate: true }
    );

    // themeColors change, update css vars and storage theme color
    watch(
      themeColors,
      val => {
        setupThemeVarsToGlobal();
        localStg.set('themeColor', val.primary);
      },
      { immediate: true }
    );

    // cache theme settings when settings change
    watch(
      settings,
      () => {
        cacheThemeSettings();
      },
      { deep: true }
    );
  });

  /** On scope dispose */
  onScopeDispose(() => {
    scope.stop();
  });

  return {
    ...toRefs(settings.value),
    darkMode,
    themeColors,
    themeFamily,
    uiTheme,
    settingsJson,
    setGrayscale,
    setColourWeakness,
    resetStore,
    setThemeScheme,
    toggleThemeScheme,
    updateThemeColors,
    setThemeFamily,
    setThemeLayout,
    setLayoutReverseHorizontalMix
  };
});
