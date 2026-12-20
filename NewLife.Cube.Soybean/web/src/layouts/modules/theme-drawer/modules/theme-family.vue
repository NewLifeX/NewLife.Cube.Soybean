<script setup lang="ts">
import { useThemeStore } from '@/store/modules/theme';
import { CUBE_THEME_FAMILIES, getCubeThemePreset, type CubeThemeFamily } from '@/theme/families';
import { $t } from '@/locales';

defineOptions({ name: 'ThemeFamily' });

const themeStore = useThemeStore();

function selectFamily(id: CubeThemeFamily) {
  themeStore.setThemeFamily(id);
}
</script>

<template>
  <ElDivider>{{ $t('theme.familyTitle') }}</ElDivider>
  <div class="theme-family">
    <p class="theme-family__hint">{{ $t('theme.familyHint') }}</p>
    <div class="theme-family__grid" role="group" :aria-label="$t('theme.familyTitle')">
      <button
        v-for="id in CUBE_THEME_FAMILIES"
        :key="id"
        type="button"
        class="theme-family__card"
        :class="{ 'is-active': themeStore.themeFamily === id }"
        :aria-pressed="themeStore.themeFamily === id"
        @click="selectFamily(id)"
      >
        <span class="theme-family__swatch" :style="{ background: getCubeThemePreset(id).palette.primary }" />
        <span class="theme-family__name">{{ $t(getCubeThemePreset(id).nameKey as App.I18n.I18nKey) }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.theme-family__hint {
  margin: 0 0 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.theme-family__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.theme-family__card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.theme-family__card:hover {
  border-color: var(--el-color-primary-light-5);
}

.theme-family__card.is-active {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary);
  color: var(--el-color-primary);
  font-weight: 600;
}

.theme-family__card:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.theme-family__swatch {
  width: 18px;
  height: 18px;
  flex: none;
  border: 2px solid var(--el-bg-color);
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--el-border-color);
}

.theme-family__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
</style>
