/**
 * 皮肤自定义渲染器与页面呈现配置（preset）注册表。
 *
 * 元数据契约（页面呈现架构 §6.6 / C-13）：
 * - `ToolbarItem.kind === 'custom'` 时按 `renderer` 名称查表；
 * - `DataField.view` 为单元格渲染器名，未注册时回退默认单元格；
 * - `PagePreset` 由共享包 `registerPagePreset` 注册，`PageLogic` 加载 `/meta` 时自动应用。
 *
 * 皮肤只需要在启动时调用 `installSkinPresets()`，再按需注册渲染器；
 * 宿主页面也可通过 `window.registerCubeToolbarRenderer` 等全局钩子扩展，不必改源码。
 */
import { registerPagePreset, type DataField, type PagePreset, type ToolbarItem } from '@newlifex/cube';
import { getFieldValue } from './field-lookup';

/** 工具栏自定义渲染上下文 */
export interface ToolbarRenderContext {
  /** 当前实体接口前缀，如 /Admin/User */
  type: string;
  /** 工具栏按钮定义 */
  item: ToolbarItem;
  /** 当前选中主键 */
  keys: string[];
  /** 当前查询参数（已合并 baseQuery 与搜索条件） */
  query: Record<string, unknown>;
  /** 重新加载列表 */
  reload: () => Promise<void>;
  /** 打开导入文件选择 */
  openImport: () => void;
  /** 导出指定格式 */
  exportFormat: (format: string) => Promise<void>;
}

/** 工具栏自定义渲染器：返回 false 表示未处理 */
export type ToolbarRenderer = (context: ToolbarRenderContext) => boolean | void | Promise<boolean | void>;

/** 单元格渲染结果；返回字符串时按纯文本渲染 */
export type CellRenderResult =
  | string
  | {
      /** 文本 */
      text: string;
      /** 文本颜色 */
      color?: string;
      /** 链接地址 */
      link?: string;
      /** 链接目标 */
      target?: string;
    }
  | null
  | undefined;

/** 单元格渲染器 */
export type CellRenderer = (field: DataField, row: Record<string, unknown>) => CellRenderResult;

const toolbarRenderers = new Map<string, ToolbarRenderer>();
const cellRenderers = new Map<string, CellRenderer>();

/**
 * 注册工具栏自定义渲染器
 *
 * @param name 渲染器名（与 `ToolbarItem.renderer` 对应，大小写不敏感）
 * @param renderer 渲染函数
 */
export function registerToolbarRenderer(name: string, renderer: ToolbarRenderer): void {
  if (!name) return;
  toolbarRenderers.set(name.toLowerCase(), renderer);
}

/**
 * 取工具栏自定义渲染器
 *
 * @param name 渲染器名
 * @returns 渲染函数；未注册返回 undefined
 */
export function getToolbarRenderer(name: string | undefined | null): ToolbarRenderer | undefined {
  if (!name) return undefined;
  return toolbarRenderers.get(name.toLowerCase());
}

/**
 * 注册单元格渲染器
 *
 * @param name 渲染器名（与 `DataField.view` 对应，大小写不敏感）
 * @param renderer 渲染函数
 */
export function registerCellRenderer(name: string, renderer: CellRenderer): void {
  if (!name) return;
  cellRenderers.set(name.toLowerCase(), renderer);
}

/**
 * 取单元格渲染器
 *
 * @param name 渲染器名
 * @returns 渲染函数；未注册返回 undefined
 */
export function getCellRenderer(name: string | undefined | null): CellRenderer | undefined {
  if (!name) return undefined;
  return cellRenderers.get(name.toLowerCase());
}

/** 内置单元格渲染器：布尔/状态文本 */
registerCellRenderer('bool', (field, row) => {
  const value = getFieldValue(row, field.name);
  return value === true || value === 1 || value === '1' ? '是' : '否';
});

registerCellRenderer('status', (field, row) => {
  const value = getFieldValue(row, field.name);
  const text = field.dataSource?.[String(value)] ?? String(value ?? '');
  return { text, color: value === true || value === 1 || value === '1' ? 'success' : 'info' };
});

/** 内置工具栏渲染器 */
registerToolbarRenderer('refresh', async context => {
  await context.reload();
  return true;
});

registerToolbarRenderer('import', context => {
  context.openImport();
  return true;
});

registerToolbarRenderer('export', async context => {
  await context.exportFormat(String(context.item.action || 'Excel'));
  return true;
});

/**
 * 安装皮肤预设
 *
 * @param presets 实体路径 → 页面呈现配置
 */
export function installPagePresets(presets: Record<string, PagePreset>): void {
  Object.entries(presets).forEach(([type, preset]) => registerPagePreset(type, preset));
}

// 宿主扩展钩子：允许运行时注册，不修改源码
declare global {
  interface Window {
    /** 注册工具栏自定义渲染器 */
    registerCubeToolbarRenderer?: (name: string, renderer: ToolbarRenderer) => void;
    /** 注册单元格渲染器 */
    registerCubeCellRenderer?: (name: string, renderer: CellRenderer) => void;
    /** 注册页面呈现配置 */
    registerCubePagePreset?: (type: string, preset: PagePreset) => void;
  }
}

if (typeof window !== 'undefined') {
  window.registerCubeToolbarRenderer = registerToolbarRenderer;
  window.registerCubeCellRenderer = registerCellRenderer;
  window.registerCubePagePreset = registerPagePreset;
}
