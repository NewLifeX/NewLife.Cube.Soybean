import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useContext } from '@sa/hooks';
import type { RouteKey } from '@elegant-router/types';
import { useRouteStore } from '@/store/modules/route';
import { useRouterPush } from '@/hooks/common/router';

export const { setupStore: setupMixMenuContext, useStore: useMixMenuContext } = useContext('mix-menu', useMixMenu);

function useMixMenu() {
  const route = useRoute();
  const routeStore = useRouteStore();
  const { selectedKey } = useMenu();

  const activeFirstLevelMenuKey = ref('');

  function setActiveFirstLevelMenuKey(key: string) {
    activeFirstLevelMenuKey.value = key;
  }

  function getActiveFirstLevelMenuKey() {
    const [firstLevelRouteName] = selectedKey.value.split('_');

    setActiveFirstLevelMenuKey(firstLevelRouteName);
  }

  const allMenus = computed<App.Global.Menu[]>(() => routeStore.menus);

  const firstLevelMenus = computed<App.Global.Menu[]>(() =>
    routeStore.menus.map(menu => {
      const { children: _, ...rest } = menu;

      return rest;
    })
  );

  const childLevelMenus = computed<App.Global.Menu[]>(
    () => routeStore.menus.find(menu => menu.key === activeFirstLevelMenuKey.value)?.children || []
  );

  const isActiveFirstLevelMenuHasChildren = computed(() => {
    if (!activeFirstLevelMenuKey.value) {
      return false;
    }

    const findItem = allMenus.value.find(item => item.key === activeFirstLevelMenuKey.value);

    return Boolean(findItem?.children?.length);
  });

  watch(
    () => route.name,
    () => {
      getActiveFirstLevelMenuKey();
    },
    { immediate: true }
  );

  return {
    allMenus,
    firstLevelMenus,
    childLevelMenus,
    isActiveFirstLevelMenuHasChildren,
    activeFirstLevelMenuKey,
    setActiveFirstLevelMenuKey,
    getActiveFirstLevelMenuKey
  };
}

export function useMenu() {
  const route = useRoute();
  const router = useRouter();
  const routeStore = useRouteStore();
  const { routerPushByKeyWithMetaQuery } = useRouterPush();

  const selectedKey = computed(() => {
    const { hideInMenu, activeMenu } = route.meta;
    const name = route.name as string;

    const routeName = (hideInMenu ? activeMenu : name) || name;

    return routeName;
  });

  const selectedKeyDummy = ref(selectedKey.value);

  watch(
    () => selectedKey.value,
    val => {
      selectedKeyDummy.value = val;
    }
  );

  /** 在菜单树中查找菜单项（用于 external/newWindow 判定） */
  function findMenuByKey(menus: App.Global.Menu[], key: string): App.Global.Menu | undefined {
    for (const menu of menus) {
      if (menu.key === key) return menu;
      const hit = menu.children ? findMenuByKey(menu.children, key) : undefined;
      if (hit) return hit;
    }
    return undefined;
  }

  function handleSelect(key: RouteKey) {
    selectedKeyDummy.value = key;

    const target = findMenuByKey(routeStore.menus, key);

    // 外部链接：直接打开，不进入 SPA 路由
    if (target?.href) {
      if (target.newWindow === false) window.location.href = target.href;
      else window.open(target.href, '_blank', 'noopener');
      selectedKeyDummy.value = selectedKey.value;
      return;
    }

    // 站内菜单勾选“新窗口打开”
    if (target?.newWindow) {
      window.open(router.resolve({ name: key }).href, '_blank', 'noopener');
      selectedKeyDummy.value = selectedKey.value;
      return;
    }

    routerPushByKeyWithMetaQuery(key);

    if (key.endsWith('-link')) {
      nextTick(() => {
        selectedKeyDummy.value = selectedKey.value;
      });
    }
  }

  return {
    selectedKey,
    selectedKeyDummy,
    handleSelect
  };
}
