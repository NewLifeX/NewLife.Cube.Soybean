/**
 * 关联表远程模糊选择的纯逻辑（对齐《皮肤功能清单》SPA-20r）。
 *
 * 后端 `/meta.search` 对大基数关联外键下发 `mapProvider`（entity/key/display/table），
 * 关联表不大时同时下发 `dataSource` 由前端渲染下拉；这里负责两类决策：
 * - 搜索控件判定：有 `dataSource` 用下拉，有 `mapProvider` 用远程模糊，纯数值列不渲染；
 * - 候选行归一：把 `/Cube/UserSearch` 与 `/api/{entity}?q=` 两种返回统一成下拉选项。
 *
 * 字段元数据可能给 PascalCase 或 camelCase，全部取值走大小写容错。
 */
import { getFieldValue } from './field-lookup';

/** 关联表信息 */
export interface MapProviderMeta {
  /** 实体名，如 User / Tenant / Department */
  entity?: string;
  /** 关联键字段名 */
  key?: string;
  /** 关联表主显示字段名 */
  display?: string;
  /** 关联表名，用于兜底接口地址 */
  table?: string;
  /** 实体所属控制器区域（后端 `mapProvider.area`，如 Admin）；缺失时按 Admin 兜底 */
  area?: string;
}

/** 远程模糊搜索选项 */
export interface MapSearchOption {
  /** 关联键（整型键为数字） */
  value: number | string;
  /** 显示文本 */
  label: string;
}

/** 远程候选接口来源 */
export interface MapSearchSource {
  /** 接口地址：用户走 `/Cube/UserSearch`，其它实体走 `/api/{entity}` */
  url: string;
  /** 关键字参数名：用户接口用 `key`，列表接口用 `q` */
  keywordParam: 'key' | 'q';
  /** 是否额外带 pageSize（列表接口取前 20 条） */
  withPageSize: boolean;
}

/** 一次远程检索最多返回的候选条数 */
export const MAP_SEARCH_LIMIT = 20;

/** 读取关联表信息；无映射时返回 null */
export function readMapProvider(field: Record<string, unknown> | null | undefined): MapProviderMeta | null {
  const raw = getFieldValue(field, 'mapProvider');
  if (!raw || typeof raw !== 'object') return null;
  const provider = raw as Record<string, unknown>;
  const entity = String(getFieldValue(provider, 'entity') ?? '').trim();
  const table = String(getFieldValue(provider, 'table') ?? '').trim();
  if (!entity && !table) return null;

  const key = String(getFieldValue(provider, 'key') ?? '').trim();
  const display = String(getFieldValue(provider, 'display') ?? '').trim();
  const area = String(getFieldValue(provider, 'area') ?? '').trim();
  return {
    entity: entity || undefined,
    key: key || undefined,
    display: display || undefined,
    table: table || undefined,
    area: area || undefined
  };
}

/** 是否用户实体（走 `/Cube/UserSearch`） */
export function isUserMapProvider(provider: MapProviderMeta | null | undefined): boolean {
  const entity = (provider?.entity ?? '').trim().toLowerCase();
  if (entity === 'user') return true;
  // 兜底：实体名缺失时按表名判断（如 User / UserX）
  return !entity && /^users?$/i.test((provider?.table ?? '').trim());
}

/**
 * 推导远程候选接口。
 *
 * @param provider 关联表信息
 * @returns 接口地址与参数约定；provider 无效时返回 null
 */
/**
 * 推导远程候选接口。
 *
 * 实体列表路由是 `/api/{area}/{controller}`（`Admin` 是区域不是控制器，`/api/Tenant` 实测 404），
 * 区域取后端 `mapProvider.area`；老版本元数据没有该字段时按 `Admin` 兜底。
 *
 * @param provider 关联表信息
 * @returns 接口地址与参数约定；provider 无效时返回 null
 */
export function resolveMapSearchSource(provider: MapProviderMeta | null | undefined): MapSearchSource | null {
  if (!provider) return null;
  if (isUserMapProvider(provider)) {
    return { url: '/Cube/UserSearch', keywordParam: 'key', withPageSize: false };
  }
  const entity = (provider.entity ?? '').trim();
  if (!entity) return null;
  const area = (provider.area ?? '').trim() || 'Admin';
  return { url: `/api/${area}/${entity}`, keywordParam: 'q', withPageSize: true };
}

/**
 * 关联键归一：整型键提交数字，其它保持字符串。
 *
 * @param value 选择的原始值
 * @returns 提交用关联键；空值返回 undefined
 */
export function normalizeMapKey(value: unknown): number | string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const text = String(value).trim();
  if (!text) return undefined;
  // 纯数字串按数字提交，避免后端反序列化 Int32/Int64 失败（超长键保留原串）
  if (/^-?\d+$/.test(text)) {
    const num = Number(text);
    return Number.isSafeInteger(num) ? num : text;
  }
  return text;
}

/**
 * 读取关联键字段的取值。
 *
 * 行返回可能是 `TenantId` 也可能是 `tenantId`，按大小写容错；键名缺省用 `Id`。
 *
 * @param row 关联表行
 * @param provider 关联表信息
 * @returns 关联键值；缺失返回 undefined
 */
export function readMapRowKey(row: Record<string, unknown>, provider: MapProviderMeta | null | undefined) {
  const keyName = provider?.key || 'Id';
  const raw = getFieldValue(row, keyName) ?? getFieldValue(row, 'id') ?? getFieldValue(row, 'Id');
  return normalizeMapKey(raw);
}

/**
 * 读取关联表的显示文本。
 *
 * 优先 `mapProvider.display`；缺失时依次尝试 displayName / name / label，最后回退主键。
 *
 * @param row 关联表行
 * @param provider 关联表信息
 * @returns 显示文本
 */
export function readMapRowLabel(row: Record<string, unknown>, provider: MapProviderMeta | null | undefined): string {
  const candidates = [provider?.display ?? '', 'displayName', 'name', 'title', 'label', 'userName', 'nickName'].filter(
    (name): name is string => Boolean(name)
  );

  for (const name of candidates) {
    const value = getFieldValue(row, name);
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value);
  }

  const key = readMapRowKey(row, provider);
  return key === undefined ? '' : String(key);
}

/**
 * 把关联表行归一为下拉选项；缺关联键的行丢弃。
 *
 * @param rows 关联表行集合（接口可能返回 `{ data: [...] }` 或直接数组）
 * @param provider 关联表信息
 * @returns 下拉选项
 */
export function toMapSearchOptions(rows: unknown, provider: MapProviderMeta | null | undefined): MapSearchOption[] {
  let list: unknown[] = [];
  if (Array.isArray(rows)) list = rows;
  else if (rows && typeof rows === 'object') {
    // 兼容 { data: [...] } / { items: [...] } / { rows: [...] } 三种包装
    const wrapped = getFieldValue(rows, 'data') ?? getFieldValue(rows, 'items') ?? getFieldValue(rows, 'rows');
    if (Array.isArray(wrapped)) list = wrapped;
  }

  const options: MapSearchOption[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      // 非对象行（分页统计等）不参与候选
    } else {
      const row = item as Record<string, unknown>;
      const value = readMapRowKey(row, provider);
      // 后端可能重复返回同一关联键（关联表未去重），下拉只保留第一条
      const identity = value === undefined ? '' : String(value);
      if (value === undefined || seen.has(identity)) {
        // 无关联键或重复行直接跳过
      } else {
        seen.add(identity);
        options.push({ value, label: readMapRowLabel(row, provider) || identity });
      }
    }
  }

  return options.slice(0, MAP_SEARCH_LIMIT);
}

/**
 * 把当前选中项保留在候选列表顶部。
 *
 * 远程检索结果通常不含已选中的关联键，若不补回，回显会退化成编号。
 *
 * @param options 新的候选列表
 * @param selected 当前选中项
 * @returns 含选中项的候选列表
 */
export function keepSelectedMapOption(
  options: MapSearchOption[],
  selected: MapSearchOption | undefined
): MapSearchOption[] {
  if (!selected) return options;
  if (options.some(item => String(item.value) === String(selected.value))) return options;
  return [selected, ...options];
}
