<script lang="ts" setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { onKeyStroke, useDebounceFn, useEventListener } from '@vueuse/core';
import type { InputInstance } from 'element-plus';
import { useRouteStore } from '@/store/modules/route';
import { useAppStore } from '@/store/modules/app';
import { addRecentMenuPath, searchMenus, type MenuSearchNode } from '@/shared/menu-search';
import { localStg } from '@/utils/storage';
import { $t } from '@/locales';
import SearchResult from './search-result.vue';
import SearchFooter from './search-footer.vue';

defineOptions({ name: 'SearchModal' });

const router = useRouter();
const appStore = useAppStore();
const routeStore = useRouteStore();

const isMobile = computed(() => appStore.isMobile);

const keyword = ref('');
const activePath = ref('');
const resultOptions = shallowRef<App.Global.Menu[]>([]);
const storedRecent = localStg.get('menuSearchRecent');
const recentPaths = ref<string[]>(Array.isArray(storedRecent) ? storedRecent.map(String) : []);

const handleSearch = useDebounceFn(search, 300);

const visible = defineModel<boolean>('show', { required: true });

const searchInput = ref<InputInstance>();

function toSearchNodes(menus: App.Global.Menu[]): MenuSearchNode[] {
  return menus.map(menu => ({
    displayName: menu.i18nKey ? $t(menu.i18nKey) : menu.label,
    url: menu.routePath,
    searchable: menu.searchable !== false,
    children: menu.children?.length ? toSearchNodes(menu.children) : undefined
  }));
}

/** 空输入时展示最近打开过的可搜索菜单 */
function showRecent() {
  const byPath = new Map(routeStore.searchMenus.filter(menu => menu.searchable !== false).map(menu => [String(menu.routePath), menu]));
  const list = recentPaths.value.map(path => byPath.get(path)).filter(Boolean) as App.Global.Menu[];
  resultOptions.value = list;
  activePath.value = list[0]?.routePath ?? '';
}

function rememberPath(path: string) {
  if (!path) return;
  recentPaths.value = addRecentMenuPath(recentPaths.value, path);
  try {
    localStg.set('menuSearchRecent', recentPaths.value);
  } catch {
    // 存储不可用时最近使用只在本次会话有效
  }
}

function search() {
  const text = keyword.value.trim();
  if (!text) {
    showRecent();
    return;
  }

  // 支持显示名/地址/拼音全拼/首字母与父级路径多关键字匹配
  const byPath = new Map<string, App.Global.Menu>(
    routeStore.searchMenus.map(menu => [String(menu.routePath), menu])
  );
  const hits = searchMenus(toSearchNodes(routeStore.menus), text, 20);
  const seen = new Set<string>();
  const list: App.Global.Menu[] = [];
  for (const hit of hits) {
    const menu = byPath.get(hit.path);
    if (!menu || seen.has(menu.routePath)) continue;
    seen.add(menu.routePath);
    list.push(menu);
  }
  resultOptions.value = list;

  activePath.value = resultOptions.value[0]?.routePath ?? '';
}

function handleClose() {
  // handle with setTimeout to prevent user from seeing some operations
  setTimeout(() => {
    visible.value = false;
    resultOptions.value = [];
    keyword.value = '';
  }, 200);
}

/** key up */
function handleUp() {
  const { length } = resultOptions.value;
  if (length === 0) return;

  const index = getActivePathIndex();
  if (index === -1) return;

  const activeIndex = index === 0 ? length - 1 : index - 1;

  activePath.value = resultOptions.value[activeIndex].routePath;
}

/** key down */
function handleDown() {
  const { length } = resultOptions.value;
  if (length === 0) return;

  const index = getActivePathIndex();
  if (index === -1) return;

  const activeIndex = index === length - 1 ? 0 : index + 1;

  activePath.value = resultOptions.value[activeIndex].routePath;
}

function getActivePathIndex() {
  return resultOptions.value.findIndex(item => item.routePath === activePath.value);
}

/** key enter */
function handleEnter() {
  if (resultOptions.value?.length === 0 || activePath.value === '') return;
  rememberPath(activePath.value);
  handleClose();
  router.push({ path: activePath.value });
}

function registerShortcut() {
  onKeyStroke('Escape', handleClose);
  onKeyStroke('Enter', handleEnter);
  onKeyStroke('ArrowUp', handleUp);
  onKeyStroke('ArrowDown', handleDown);
}

/** open dialog and set input focus */
function setFocus() {
  setTimeout(() => {
    searchInput.value?.focus();
  });
}

registerShortcut();

// Ctrl/⌘ + K：任意位置打开并聚焦菜单搜索
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    visible.value = true;
    setFocus();
  }
});

watch(visible, open => {
  if (!open) return;
  keyword.value = '';
  showRecent();
  setFocus();
});
</script>

<template>
  <ElDialog
    v-model="visible"
    :show-close="false"
    append-to-body
    class="search-modal fixed left-0 right-0"
    :class="[isMobile ? 'size-full top-0px rounded-0' : 'w-630px top-50px']"
    @open-auto-focus="setFocus"
    @close="handleClose"
  >
    <ElInput
      ref="searchInput"
      v-model="keyword"
      class="menu-search-input"
      clearable
      :placeholder="$t('common.keywordSearch')"
      @input="handleSearch"
    >
      <template #prefix>
        <icon-uil-search class="text-15px" />
      </template>
      <template v-if="isMobile" #append>
        <ElButton type="primary" plain @click="handleClose">{{ $t('common.cancel') }}</ElButton>
      </template>
    </ElInput>

    <div>
      <ElEmpty
        v-if="resultOptions.length === 0"
        :description="keyword.trim() ? $t('page.shell.menuSearchEmpty') : $t('common.noData')"
        :image-size="50"
      />
      <SearchResult v-else v-model:path="activePath" :options="resultOptions" :keyword="keyword" @enter="handleEnter" />
    </div>
    <template #footer>
      <SearchFooter v-if="!isMobile" />
    </template>
  </ElDialog>
</template>

<style lang="scss">
.search-modal {
  .el-dialog__header {
    display: none;
  }
  .el-dialog__body {
    padding: 10px 15px 0;
  }
  .el-dialog__footer {
    border-top-width: 1px;
  }
}
</style>
