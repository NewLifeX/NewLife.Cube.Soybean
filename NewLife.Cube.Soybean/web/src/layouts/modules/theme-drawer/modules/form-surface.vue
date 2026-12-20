<script setup lang="ts">
import { useFormSurface, type FormSurface } from '@/shared/form-surface';
import { $t } from '@/locales';

defineOptions({ name: 'FormSurfacePreference' });

const { formSurface, setFormSurface } = useFormSurface();

const options: Array<{ id: FormSurface; labelKey: App.I18n.I18nKey }> = [
  { id: 'drawer', labelKey: 'theme.formSurfaceDrawer' },
  { id: 'modal', labelKey: 'theme.formSurfaceModal' }
];
</script>

<template>
  <ElDivider>{{ $t('theme.formSurfaceTitle') }}</ElDivider>
  <div class="form-surface">
    <p class="form-surface__hint">{{ $t('theme.formSurfaceHint') }}</p>
    <div class="form-surface__options" role="group" :aria-label="$t('theme.formSurfaceTitle')">
      <ElButton
        v-for="item in options"
        :key="item.id"
        size="small"
        :type="formSurface === item.id ? 'primary' : 'default'"
        :plain="formSurface !== item.id"
        :aria-pressed="formSurface === item.id"
        @click="setFormSurface(item.id)"
      >
        {{ $t(item.labelKey) }}
      </ElButton>
    </div>
  </div>
</template>

<style scoped>
.form-surface__hint {
  margin: 0 0 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.form-surface__options {
  display: flex;
  gap: 8px;
}
</style>
