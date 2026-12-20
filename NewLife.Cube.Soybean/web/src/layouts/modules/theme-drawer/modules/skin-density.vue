<script setup lang="ts">
import { useSkinDensity, type SkinDensity } from '@/shared/skin-density';
import { $t } from '@/locales';

defineOptions({ name: 'SkinDensity' });

const { skinDensity, setSkinDensity } = useSkinDensity();

const options: Array<{ id: SkinDensity; labelKey: App.I18n.I18nKey }> = [
  { id: 'comfortable', labelKey: 'theme.densityComfortable' },
  { id: 'compact', labelKey: 'theme.densityCompact' }
];
</script>

<template>
  <ElDivider>{{ $t('theme.densityTitle') }}</ElDivider>
  <div class="skin-density">
    <p class="skin-density__hint">{{ $t('theme.densityHint') }}</p>
    <div class="skin-density__options" role="group" :aria-label="$t('theme.densityTitle')">
      <ElButton
        v-for="item in options"
        :key="item.id"
        size="small"
        :type="skinDensity === item.id ? 'primary' : 'default'"
        :plain="skinDensity !== item.id"
        :aria-pressed="skinDensity === item.id"
        @click="setSkinDensity(item.id)"
      >
        {{ $t(item.labelKey) }}
      </ElButton>
    </div>
  </div>
</template>

<style scoped>
.skin-density__hint {
  margin: 0 0 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.skin-density__options {
  display: flex;
  gap: 8px;
}
</style>
