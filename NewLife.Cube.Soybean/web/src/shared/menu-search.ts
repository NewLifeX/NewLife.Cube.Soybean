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
