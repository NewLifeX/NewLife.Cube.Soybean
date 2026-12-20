/**
 * 菜单搜索（顶栏快速导航）。
 *
 * 后端 MenuTree 已下发隐藏菜单（visible=false），搜索覆盖全部可访问菜单；
 * 支持显示名/菜单名/地址/拼音全拼/首字母与父级路径多关键字匹配。
 */
import { pinyin } from 'pinyin-pro';
import { getFieldValue } from './field-lookup';

/** 菜单节点（最小必要字段） */
export interface MenuSearchNode {
  /** 菜单编号 */
  id?: number;
  /** 菜单名（控制器名） */
  name?: string;
  /** 显示名 */
  displayName?: string;
  /** 路由地址 */
  url?: string;
  /** 图标 */
  icon?: string;
  /** 是否可见 */
  visible?: boolean;
  /** 菜单描述（/Cube/MenuTree 的 remark），列表页头右侧展示 */
  remark?: string;
  /** 是否参与菜单搜索（后端可把业务专用页设为 false） */
  searchable?: boolean;
  /** 子菜单 */
  children?: MenuSearchNode[];
}

/** 扁平化后的搜索结果 */
export interface MenuSearchItem {
  /** 菜单节点 */
  node: MenuSearchNode;
  /** 路由地址 */
  path: string;
  /** 显示名 */
  title: string;
  /** 父级显示名路径 */
  parentPath: string;
  /** 匹配得分，越高越优先 */
  score: number;
}

function normalize(value: string | undefined | null): string {
  return String(value ?? '').trim().toLowerCase();
}

/** 可用于匹配的地址：去掉协议与查询串，统一前斜杠 */
function routePath(url: string | undefined): string {
  const text = (url ?? '').trim();
  if (!text || text.startsWith('~') || text === '#' || /^(https?:)?\/\//i.test(text)) return '';
  const path = text.split('?')[0];
  return path.startsWith('/') ? path : `/${path}`;
}

/** 菜单路径匹配结果 */
export interface MenuMatch {
  /** 命中的菜单节点 */
  node: MenuSearchNode;
  /** 菜单原始地址 */
  path: string;
  /** 菜单名（displayName 优先，回退 name） */
  title: string;
  /** 菜单描述（已去首尾空白；无描述为空串） */
  remark: string;
}

/** 规范化用于匹配的路径：去查询串/哈希、统一前斜杠、去尾斜杠、忽略大小写 */
function matchPath(value: string | undefined | null): string {
  const text = String(value ?? '').trim();
  if (!text || text.startsWith('~') || text === '#' || /^(https?:)?\/\//i.test(text)) return '';

  const raw = text.split(/[?#]/)[0].trim();
  if (!raw) return '';

  let path = raw.startsWith('/') ? raw : `/${raw}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');

  return path.toLowerCase();
}

/**
 * 菜单是否可见（侧栏与页头共用）：后端下发的 visible/Visible 大小写不一致，统一按字段兼容读取；
 * 缺失视为不可见
 */
export function isMenuVisible(node: unknown): boolean {
  return Boolean(getFieldValue(node, 'visible'));
}

/**
 * 前缀兜底的段数：叶子页面的子路由（如 /Admin/User/Add）可落到叶子菜单。
 * 路由地址就是菜单地址（vue-router 已剥离部署 base），不需要后缀匹配，
 * 后缀匹配还会让 /Admin/Ghost 误配到另一分支的 /Other/Admin/Ghost。
 */
function matchSegments(path: string, target: string): number {
  return target.startsWith(`${path}/`) ? path.split('/').filter(Boolean).length : 0;
}

/** 是否含子菜单：分组节点只允许精确匹配，不参与前缀兜底 */
function hasChildMenus(node: MenuSearchNode): boolean {
  const children = getFieldValue(node, 'children');
  return Array.isArray(children) && children.length > 0;
}

interface MenuPathCandidate {
  item: MenuSearchItem;
  tier: number;
  segments: number;
  length: number;
  visible: number;
}

/** 把单个菜单项转换为匹配候选；分组节点只保留精确匹配，不匹配时返回 undefined */
function toPathCandidate(item: MenuSearchItem, target: string): MenuPathCandidate | undefined {
  const path = matchPath(item.path);
  if (!path) return undefined;

  const visible = isMenuVisible(item.node) ? 1 : 0;
  if (path === target) {
    return { item, tier: 2, segments: Number.MAX_SAFE_INTEGER, length: path.length, visible };
  }

  // 有子菜单的节点只是分组（如 /Admin），不能把未知子路径 /Admin/Ghost 兜底到分组
  if (hasChildMenus(item.node)) return undefined;

  const segments = matchSegments(path, target);
  if (!segments) return undefined;

  return { item, tier: 1, segments, length: path.length, visible };
}

/** 判断候选是否优于当前最佳：精确优先，其次匹配段数、地址长度、可见菜单 */
function isBetterCandidate(candidate: MenuPathCandidate, best: MenuPathCandidate | undefined): boolean {
  if (!best) return true;
  if (candidate.tier !== best.tier) return candidate.tier > best.tier;
  if (candidate.segments !== best.segments) return candidate.segments > best.segments;
  if (candidate.length !== best.length) return candidate.length > best.length;
  return candidate.visible > best.visible;
}

/**
 * 按当前路由地址匹配菜单树节点。
 *
 * 匹配优先级：完整地址优先于前缀；前缀兜底中，匹配段数越多、地址越长越优先；
 * 同一地址有重复菜单时优先可见菜单，隐藏菜单仅在无可见项时兜底。
 * 含子菜单的分组节点只参与精确匹配，不会把未知子路径兜底到分组。
 * 这样 `/Admin/User` 不会被子级菜单 `/Admin` 抢先命中，`/Admin/Ghost` 也不会落到 `/Admin`。
 *
 * @param menus 菜单树（可含隐藏菜单）
 * @param currentPath 当前路由地址
 * @returns 命中菜单；地址为空或无匹配时返回 undefined
 */
export function resolveMenuByPath(menus: MenuSearchNode[], currentPath: string): MenuMatch | undefined {
  const target = matchPath(currentPath);
  if (!target) return undefined;

  let best: MenuPathCandidate | undefined;
  for (const item of flattenSearchMenus(menus)) {
    const candidate = toPathCandidate(item, target);
    if (candidate && isBetterCandidate(candidate, best)) best = candidate;
  }

  if (!best) return undefined;

  const node = best.item.node;
  // 显示名为空白时回退菜单名
  const title =
    [getFieldValue(node, 'displayName'), getFieldValue(node, 'name')]
      .map(value => String(value ?? '').trim())
      .find(Boolean) ?? '';
  const remark = String(getFieldValue(node, 'remark') ?? '').trim();

  return { node, path: best.item.path, title, remark };
}

/** 收集全部叶子菜单（有 URL 且非外部链接），保留父级路径 */
export function flattenSearchMenus(menus: MenuSearchNode[], parents: string[] = []): MenuSearchItem[] {
  const result: MenuSearchItem[] = [];
  for (const node of menus ?? []) {
    const title = String(getFieldValue(node, 'displayName') ?? getFieldValue(node, 'name') ?? '');
    const url = getFieldValue(node, 'url');
    const path = routePath(typeof url === 'string' ? url : undefined);
    if (path) {
      result.push({ node, path, title, parentPath: parents.join(' / '), score: 0 });
    }
    const children = getFieldValue(node, 'children');
    if (Array.isArray(children) && children.length) {
      result.push(...flattenSearchMenus(children as MenuSearchNode[], [...parents, title]));
    }
  }
  return result;
}

/** 拼音候选：全拼与首字母 */
function pinyinOf(text: string): { full: string; initials: string } {
  if (!text) return { full: '', initials: '' };
  try {
    return {
      full: pinyin(text, { toneType: 'none', type: 'array' }).join('').toLowerCase(),
      initials: pinyin(text, { pattern: 'first', toneType: 'none', type: 'array' }).join('').toLowerCase()
    };
  } catch {
    return { full: '', initials: '' };
  }
}

/** 单个关键字的匹配得分（0 表示不匹配） */
function scoreKeyword(item: MenuSearchItem, keyword: string): number {
  const title = normalize(item.title);
  const name = normalize(getFieldValue(item.node, 'name') as string | undefined);
  const path = normalize(item.path);
  const parent = normalize(item.parentPath);
  const py = pinyinOf(item.title);

  if (title === keyword) return 100;
  if (title.startsWith(keyword)) return 90;
  if (title.includes(keyword)) return 80;
  if (name.includes(keyword)) return 70;
  if (py.full.startsWith(keyword)) return 65;
  if (py.initials.startsWith(keyword)) return 60;
  if (py.full.includes(keyword) || py.initials.includes(keyword)) return 55;
  if (path.includes(keyword)) return 40;
  if (parent.includes(keyword)) return 30;
  return 0;
}

/**
 * 菜单搜索
 *
 * 多关键字以空格分隔，要求每个关键字都能在菜单的某一维度命中。
 *
 * @param menus 菜单树（可含隐藏菜单）
 * @param keyword 搜索词
 * @param limit 返回条数上限
 * @returns 按匹配质量排序的结果
 */
export function searchMenus(menus: MenuSearchNode[], keyword: string, limit = 20): MenuSearchItem[] {
  const text = normalize(keyword);
  if (!text) return [];

  const words = text.split(/\s+/).filter(Boolean);
  const items = flattenSearchMenus(menus);
  const hits: MenuSearchItem[] = [];

  for (const item of items) {
    // 只在搜索时排除业务专用页；页头/面包屑仍可按路径解析到它的标题与描述
    if (getFieldValue(item.node, 'searchable') === false) continue;
    let total = 0;
    let matched = true;
    for (const word of words) {
      const score = scoreKeyword(item, word);
      if (!score) {
        matched = false;
        break;
      }
      total += score;
    }
    if (matched) hits.push({ ...item, score: total });
  }

  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, Math.max(limit, 1));
}

/** 命中高亮片段 */
export interface MenuHighlightPart {
  text: string;
  match: boolean;
}

/**
 * 按关键字（不区分大小写）拆分文本用于高亮，返回纯文本片段而非 HTML。
 *
 * @param text 原始文本
 * @param keyword 搜索词
 * @returns 高亮片段数组
 */
export function highlightMenuText(text: string, keyword: string): MenuHighlightPart[] {
  const source = String(text ?? '');
  const keywordText = String(keyword ?? '').trim();
  if (!source || !keywordText) return [{ text: source, match: false }];

  const lowerSource = source.toLowerCase();
  const lowerKeyword = keywordText.toLowerCase();
  const parts: MenuHighlightPart[] = [];
  let start = 0;
  while (start < source.length) {
    const index = lowerSource.indexOf(lowerKeyword, start);
    if (index < 0) break;
    if (index > start) parts.push({ text: source.slice(start, index), match: false });
    parts.push({ text: source.slice(index, index + keywordText.length), match: true });
    start = index + keywordText.length;
  }
  if (start < source.length) parts.push({ text: source.slice(start), match: false });
  return parts.length ? parts : [{ text: source, match: false }];
}

/**
 * 记录最近使用的菜单路径：去重、最近优先、最多保留 limit 条。
 *
 * @param paths 已有路径
 * @param path 新打开路径
 * @param limit 保留条数
 * @returns 新数组
 */
export function addRecentMenuPath(paths: readonly string[] | null | undefined, path: string, limit = 6): string[] {
  const target = String(path ?? '').trim();
  if (!target) return [...(paths ?? [])].slice(0, Math.max(limit, 1));
  const unique = [...new Set((paths ?? []).filter(item => item !== target))];
  return [target, ...unique].slice(0, Math.max(limit, 1));
}
