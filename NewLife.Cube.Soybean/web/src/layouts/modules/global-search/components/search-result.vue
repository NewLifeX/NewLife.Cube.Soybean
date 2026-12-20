<script lang="ts" setup>
import { useThemeStore } from '@/store/modules/theme';
import { highlightMenuText } from '@/shared/menu-search';
import { $t } from '@/locales';

defineOptions({ name: 'SearchResult' });

interface Props {
  options: App.Global.Menu[];
  keyword?: string;
}

withDefaults(defineProps<Props>(), { keyword: '' });

interface Emits {
  (e: 'enter'): void;
}

const emit = defineEmits<Emits>();

const theme = useThemeStore();

const active = defineModel<string>('path', { required: true });

async function handleMouseEnter(item: App.Global.Menu) {
  active.value = item.routePath;
}

function handleTo() {
  emit('enter');
}
</script>

<template>
  <ElScrollbar>
    <div class="pb-12px">
      <template v-for="item in options" :key="item.routePath">
        <div
          class="mt-8px h-56px flex-y-center cursor-pointer justify-between rounded-4px bg-#e5e7eb px-14px dark:bg-dark"
          :style="{
            background: item.routePath === active ? theme.themeColor : '',
            color: item.routePath === active ? '#fff' : ''
          }"
          @click="handleTo"
          @mouseenter="handleMouseEnter(item)"
        >
          <component :is="item.icon" />
          <span class="ml-5px flex-1">
            <template
              v-for="(part, index) in highlightMenuText((item.i18nKey && $t(item.i18nKey)) || item.label, keyword)"
              :key="index"
            >
              <mark v-if="part.match" class="menu-search-mark">{{ part.text }}</mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </span>
          <icon-ant-design-enter-outlined class="icon mr-3px p-2px text-20px" />
        </div>
      </template>
    </div>
  </ElScrollbar>
</template>

<style lang="scss" scoped>
.menu-search-mark {
  padding: 0 1px;
  border-radius: 2px;
  background: var(--el-color-warning-light-7);
  color: inherit;
}
</style>
