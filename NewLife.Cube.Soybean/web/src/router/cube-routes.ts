import type { ElegantConstRoute } from '@elegant-router/types';
import type { MenuItem } from '@newlifex/cube';
import { getGlobalMenusByAuthRoutes } from '@/store/modules/route/shared';
import { getFieldValue } from '@/shared/field-lookup';
import { createExtraRoutes } from '@/shared/extra-routes';
import { isMenuVisible } from '@/shared/menu-search';
import { resolveIconName } from '@/utils/icon';

/** 工作台固定路由（默认首页，始终排在菜单第一位） */
export const WORKBENCH_PATH = '/workbench';

/** 菜单图标为 Cube 的 fa-* 简名，转换为 iconify 名称；无法识别时回退默认图标 */
const ICON_MAP: Record<string, string> = {
  'fa-tachometer': 'fa6-solid:gauge-high',
  'fa-dashboard': 'fa6-solid:gauge-high',
  'fa-desktop': 'fa6-solid:desktop',
  'fa-table': 'fa6-solid:table',
  'fa-table-list': 'fa6-solid:table-list',
  'fa-th': 'fa6-solid:table-cells',
  'fa-th-large': 'fa6-solid:table-cells-large',
  'fa-list': 'fa6-solid:list',
  'fa-list-alt': 'fa6-solid:list',
  'fa-home': 'fa6-solid:house',
  'fa-database': 'fa6-solid:database',
  'fa-server': 'fa6-solid:server',
  'fa-hdd': 'fa6-solid:hard-drive',
  'fa-file': 'fa6-solid:file',
  'fa-file-text': 'fa6-solid:file-lines',
  'fa-file-text-o': 'fa6-solid:file-lines',
  'fa-folder': 'fa6-solid:folder',
  'fa-folder-open': 'fa6-solid:folder-open',
  'fa-wrench': 'fa6-solid:wrench',
  'fa-cog': 'fa6-solid:gear',
  'fa-gear': 'fa6-solid:gear',
  'fa-sliders': 'fa6-solid:sliders',
  'fa-history': 'fa6-solid:clock-rotate-left',
  'fa-clock-o': 'fa6-solid:clock',
  'fa-calendar': 'fa6-solid:calendar',
  'fa-tasks': 'fa6-solid:list-check',
  'fa-navicon': 'fa6-solid:bars',
  'fa-bars': 'fa6-solid:bars',
  'fa-user': 'fa6-solid:user',
  'fa-user-o': 'fa6-solid:user',
  'fa-users': 'fa6-solid:users',
  'fa-user-plus': 'fa6-solid:user-plus',
  'fa-user-secret': 'fa6-solid:user-secret',
  'fa-user-circle': 'fa6-solid:circle-user',
  'fa-user-circle-o': 'fa6-solid:circle-user',
  'fa-user-tie': 'fa6-solid:user-tie',
  'fa-user-shield': 'fa6-solid:user-shield',
  'fa-user-cog': 'fa6-solid:user-gear',
  'fa-key': 'fa6-solid:key',
  'fa-lock': 'fa6-solid:lock',
  'fa-shield': 'fa6-solid:shield-halved',
  'fa-unlock': 'fa6-solid:lock-open',
  'fa-star': 'fa6-solid:star',
  'fa-bomb': 'fa6-solid:bomb',
  'fa-bug': 'fa6-solid:bug',
  'fa-area-chart': 'fa6-solid:chart-area',
  'fa-line-chart': 'fa6-solid:chart-line',
  'fa-bar-chart': 'fa6-solid:chart-column',
  'fa-chart-line': 'fa6-solid:chart-line',
  'fa-chart-pie': 'fa6-solid:chart-pie',
  'fa-pie-chart': 'fa6-solid:chart-pie',
  'fa-shopping-cart': 'fa6-solid:cart-shopping',
  'fa-shopping-bag': 'fa6-solid:bag-shopping',
  'fa-tags': 'fa6-solid:tags',
  'fa-tag': 'fa6-solid:tag',
  'fa-book': 'fa6-solid:book',
  'fa-book-open': 'fa6-solid:book-open',
  'fa-graduation-cap': 'fa6-solid:graduation-cap',
  'fa-envelope': 'fa6-solid:envelope',
  'fa-envelope-o': 'fa6-solid:envelope',
  'fa-bell': 'fa6-solid:bell',
  'fa-bell-o': 'fa6-solid:bell',
  'fa-comments': 'fa6-solid:comments',
  'fa-comment': 'fa6-solid:comment',
  'fa-paper-plane': 'fa6-solid:paper-plane',
  'fa-inbox': 'fa6-solid:inbox',
  'fa-edit': 'fa6-solid:pen-to-square',
  'fa-pencil': 'fa6-solid:pencil',
  'fa-trash': 'fa6-solid:trash',
  'fa-trash-o': 'fa6-solid:trash',
  'fa-search': 'fa6-solid:magnifying-glass',
  'fa-sign-in': 'fa6-solid:right-to-bracket',
  'fa-sign-out': 'fa6-solid:right-from-bracket',
  'fa-signal': 'fa6-solid:signal',
  'fa-exchange': 'fa6-solid:right-left',
  'fa-credit-card': 'fa6-solid:credit-card',
  'fa-money': 'fa6-solid:money-bill',
  'fa-cny': 'fa6-solid:yen-sign',
  'fa-percent': 'fa6-solid:percent',
  'fa-calculator': 'fa6-solid:calculator',
  'fa-cube': 'fa6-solid:cube',
  'fa-cubes': 'fa6-solid:cubes',
  'fa-flask': 'fa6-solid:flask',
  'fa-industry': 'fa6-solid:industry',
  'fa-store': 'fa6-solid:store',
  'fa-truck': 'fa6-solid:truck',
  'fa-plug': 'fa6-solid:plug',
  'fa-map': 'fa6-solid:map',
  'fa-map-marker': 'fa6-solid:location-dot',
  'fa-globe': 'fa6-solid:globe',
  'fa-language': 'fa6-solid:language',
  'fa-mobile': 'fa6-solid:mobile-screen-button',
  'fa-paint-brush': 'fa6-solid:paintbrush',
  'fa-palette': 'fa6-solid:palette',
  'fa-image': 'fa6-solid:image',
  'fa-picture-o': 'fa6-solid:image',
  'fa-clipboard': 'fa6-solid:clipboard',
  'fa-sitemap': 'fa6-solid:sitemap',
  'fa-project-diagram': 'fa6-solid:diagram-project',
  'fa-code': 'fa6-solid:code',
  'fa-terminal': 'fa6-solid:terminal',
  'fa-plug-circle-bolt': 'fa6-solid:plug-circle-bolt'
};

/** 实体语义名 → iconify 名称（Element Plus 图标集没有同名项时的显式映射） */
const SEMANTIC_ICONS: Record<string, string> = {
  role: 'ep:avatar',
  area: 'ep:location',
  app: 'ep:grid',
  db: 'ep:box',
  log: 'ep:list',
  tenant: 'ep:office-building',
  widget: 'mdi:view-dashboard-variant',
};

function toIcon(icon?: string) {
  if (!icon) return undefined;
  const name = icon.trim();
  if (!name) return undefined;
  if (name.includes(':')) return name;
  if (ICON_MAP[name]) return ICON_MAP[name];
  // 实体语义名（Widget / Role / Area…）在 Element Plus 图标集里没有同名项，显式指定
  const semantic = SEMANTIC_ICONS[name.toLowerCase()];
  if (semantic) return semantic;
  // Element Plus 图标名（如 Operation）转 iconify ep 名称
  return /^[A-Z]/.test(name) ? resolveIconName(name) : 'mdi:menu';
}

/** 菜单 URL 转换为可注册的路由路径；外部链接与不可用菜单返回空串 */
export function toRoutePath(menu: MenuItem): string {
  const url = String(getFieldValue(menu, 'url') ?? '').trim();
  if (!url || url.startsWith('~') || url === '#' || /^(https?:)?\/\//i.test(url)) return '';
  const path = url.split('?')[0];
  return path.startsWith('/') ? path : `/${path}`;
}

/** 是否外部链接（http/https/协议相对） */
export function isExternalUrl(url: string) {
  return /^(https?:)?\/\//i.test(String(url ?? '').trim());
}

/** 外部菜单的占位路由路径（真实地址在 meta.href，点击后由守卫打开） */
export function externalRoutePath(menu: MenuItem, index: number) {
  const id = getFieldValue(menu, 'id');
  return `/external/${id ?? index}`;
}

/** 由路由路径生成唯一路由名，如 /Projects/Product → Projects_Product */
export function toRouteName(path: string) {
  return path
    .split('/')
    .filter(Boolean)
    .map(segment => segment.replace(/[^\w-]/g, ''))
    .join('_');
}

function menuText(menu: MenuItem, name: string) {
  const value = getFieldValue(menu, name);
  return value === null || value === undefined ? '' : String(value);
}

function menuChildren(menu: MenuItem): MenuItem[] {
  const children = getFieldValue(menu, 'children');
  return Array.isArray(children) ? (children as MenuItem[]) : [];
}

function toLeafRoute(menu: MenuItem, path: string, order: number, singleLevel: boolean): ElegantConstRoute {
  const url = menuText(menu, 'url');
  return {
    name: toRouteName(path),
    path,
    component: singleLevel ? 'layout.base$view.dynamic' : 'view.dynamic',
    props: { menuPath: path },
    meta: {
      title: menuText(menu, 'displayName') || menuText(menu, 'name'),
      icon: toIcon(menuText(menu, 'icon') || menuText(menu, 'name')),
      order,
      hideInMenu: !isMenuVisible(menu),
      newWindow: getFieldValue(menu, 'newWindow') === true,
      href: isExternalUrl(url) ? url : undefined,
      searchable: getFieldValue(menu, 'searchable') === false ? false : undefined,
      cubePath: path
    } as ElegantConstRoute['meta']
  };
}

/** 把任意深度的菜单树压平为两级，中间层级不生成独立页面 */
function collectLeafMenus(menu: MenuItem): MenuItem[] {
  const children = menuChildren(menu);
  if (!children.length) return [menu];
  return children.flatMap(child => collectLeafMenus(child));
}

/**
 * 将魔方菜单树转换为 soybean 的 ElegantConstRoute 列表
 *
 * - 有子节点的菜单生成一级分组路由（layout.base），子菜单为扁平叶子路由
 * - 工作台作为固定菜单置顶
 */
export function createCubeRoutes(tree: MenuItem[]) {
  const workbenchRoute: ElegantConstRoute = {
    name: 'workbench',
    path: WORKBENCH_PATH,
    component: 'layout.base$view.dynamic',
    props: { menuPath: WORKBENCH_PATH, workbench: true },
    meta: {
      title: '工作台',
      i18nKey: 'route.workbench',
      icon: 'mdi:view-dashboard-outline',
      order: 0,
      cubePath: WORKBENCH_PATH
    } as ElegantConstRoute['meta']
  };

  const routes: ElegantConstRoute[] = [workbenchRoute];
  const usedPaths = new Set<string>([WORKBENCH_PATH]);

  tree.forEach((menu, index) => {
    const rawUrl = menuText(menu, 'url');
    const external = isExternalUrl(rawUrl);
    const path = external ? externalRoutePath(menu, index) : toRoutePath(menu);
    if (!path || usedPaths.has(path)) return;

    if (external) {
      usedPaths.add(path);
      routes.push(toLeafRoute(menu, path, index + 1, true));
      return;
    }

    const leaves = collectLeafMenus(menu);

    if (leaves.length === 1 && leaves[0] === menu) {
      usedPaths.add(path);
      routes.push(toLeafRoute(menu, path, index + 1, true));
      return;
    }

    const children = leaves
      .map((leaf, leafIndex) => {
        const leafUrl = menuText(leaf, 'url');
        const leafExternal = isExternalUrl(leafUrl);
        const leafPath = leafExternal ? externalRoutePath(leaf, leafIndex) : toRoutePath(leaf);
        if (!leafPath || usedPaths.has(leafPath)) return null;
        usedPaths.add(leafPath);
        return toLeafRoute(leaf, leafPath, leafIndex + 1, false);
      })
      .filter(Boolean) as ElegantConstRoute[];

    if (!children.length) return;

    routes.push({
      name: toRouteName(path),
      path,
      component: 'layout.base',
      meta: {
        title: menuText(menu, 'displayName') || menuText(menu, 'name'),
        icon: toIcon(menuText(menu, 'icon') || menuText(menu, 'name')),
        order: index + 1,
        hideInMenu: !isMenuVisible(menu)
      } as ElegantConstRoute['meta'],
      children
    });
  });

  // 菜单树之外的「控制器/动作」型入口（如租户列表的成员管理），必须显式注册才能被守卫放行
  routes.push(...createExtraRoutes([...usedPaths, ...collectRoutePaths(routes)]));

  return { routes, home: WORKBENCH_PATH };
}

/** 由路由构建侧边栏菜单 */
export function createCubeMenus(routes: ElegantConstRoute[]) {
  return getGlobalMenusByAuthRoutes(routes);
}

/** 收集所有可访问路径，用于守卫判断 403/404 */
export function collectRoutePaths(routes: ElegantConstRoute[]) {
  const paths = new Set<string>();
  routes.forEach(route => {
    paths.add(route.path);
    route.children?.forEach(child => paths.add(child.path));
  });
  return paths;
}
