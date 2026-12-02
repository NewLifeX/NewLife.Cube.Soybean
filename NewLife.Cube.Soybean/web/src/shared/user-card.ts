/**
 * 用户卡片契约（meta.ui.userCard）解析。
 *
 * 后端 UserController 通过 OnGetPageUi 下发关联维度描述；旧版 Cube 包没有该契约时，
 * 使用内置 fallback，保证皮肤升级与后端升级可以分步进行。
 */
import { getFieldValue } from './field-lookup';

/** 用户卡片关联维度 */
export interface UserCardRelation {
  /** 稳定键：binds/tokens/sessions/logs/oauth/notices */
  key: string;
  /** 后端本地化标题 */
  title?: string;
  /** 图标语义名 */
  icon?: string;
  /** 实体 API 路径 */
  entity: string;
  /** 查询参数模板，支持 {id} 占位符 */
  query?: Record<string, string>;
  /** 排序字段 */
  sort?: string;
  /** 是否降序 */
  desc?: boolean;
  /** 展示列 */
  columns?: string[];
  /** 脱敏字段 */
  mask?: string[];
}

/** 用户卡片配置 */
export interface UserCardConfig {
  /** 头像字段 */
  avatarField?: string;
  /** 主标题字段 */
  titleField?: string;
  /** 副标题字段 */
  subtitleField?: string;
  /** 关联维度 */
  relations: UserCardRelation[];
}

/** 标准键 → 前端文案键 */
export const USER_CARD_TITLES: Record<string, string> = {
  binds: 'page.userDetail.oauthBinds',
  tokens: 'page.userDetail.tokens',
  sessions: 'page.userDetail.sessions',
  logs: 'page.userDetail.logs',
  oauth: 'page.userDetail.oauthLogs',
  notices: 'page.userDetail.notices',
  tenants: 'page.userDetail.tenants'
};

/** 内置关联维度（旧版后端兜底） */
export const FALLBACK_USER_RELATIONS: UserCardRelation[] = [
  {
    key: 'binds',
    icon: 'link',
    entity: '/Admin/UserConnect',
    query: { userId: '{id}' },
    sort: 'Id',
    desc: true,
    columns: ['Provider', 'NickName', 'OpenId', 'UnionId', 'Enable', 'UpdateTime'],
    mask: ['OpenId', 'UnionId']
  },
  {
    key: 'tokens',
    icon: 'key',
    entity: '/Admin/UserToken',
    query: { userId: '{id}' },
    sort: 'Id',
    desc: true,
    columns: ['Token', 'Url', 'Expire', 'Enable', 'LastTime', 'LastIP'],
    mask: ['Token']
  },
  {
    key: 'sessions',
    icon: 'laptop',
    entity: '/Admin/UserOnline',
    query: { userId: '{id}' },
    sort: 'UpdateTime',
    desc: true,
    columns: ['Platform', 'OS', 'Brower', 'Device', 'Address', 'OnlineTime', 'UpdateTime']
  },
  {
    key: 'logs',
    icon: 'file-text',
    entity: '/Admin/Log',
    query: { userId: '{id}' },
    sort: 'Id',
    desc: true,
    columns: ['Category', 'Action', 'Remark', 'CreateTime']
  },
  {
    key: 'oauth',
    icon: 'history',
    entity: '/Admin/OAuthLog',
    query: { userId: '{id}' },
    sort: 'Id',
    desc: true,
    columns: ['Provider', 'Action', 'Success', 'CreateTime']
  },
  {
    key: 'notices',
    icon: 'bell',
    entity: '/Admin/NotificationRecord',
    query: { userId: '{id}', channel: 'InApp' },
    sort: 'Id',
    desc: true,
    columns: ['Channel', 'Title', 'Success', 'Read', 'CreateTime']
  }
];

/** 内置用户卡片配置 */
export const DEFAULT_USER_CARD: UserCardConfig = {
  avatarField: 'Avatar',
  titleField: 'DisplayName',
  subtitleField: 'Name',
  relations: FALLBACK_USER_RELATIONS
};

function normalizeEntity(entity: string): string {
  const text = entity.trim().replace(/^\/+/, '');
  return text ? `/${text}` : '';
}

function normalizeList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.map(item => String(item ?? '').trim()).filter(Boolean);
  return list.length ? list : undefined;
}

function normalizeQuery(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>)
    .map(([key, val]) => [key, String(val ?? '')] as const)
    .filter(([key]) => !!key);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * 合并关系查询模板。
 *
 * 关联主键以内置维度声明的键名为准（如 `userId`）；后端自定义 query 里
 * 同值的 `{id}` 占位键不再重复保留，避免向实体接口多传一个无用参数。
 */
function mergeQuery(
  base: Record<string, string> | undefined,
  custom: Record<string, string> | undefined
): Record<string, string> {
  const merged = { ...(base ?? {}) };
  for (const [key, value] of Object.entries(custom ?? {})) {
    if (value === '{id}' && Object.values(merged).includes('{id}')) continue;
    merged[key] = value;
  }
  return merged;
}

/**
 * 解析 meta.ui.userCard
 *
 * @param ui 页面元数据中的 ui 扩展
 * @returns 归一后的用户卡片配置；无契约时返回内置配置
 */
export function resolveUserCard(ui?: Record<string, unknown> | null): UserCardConfig {
  const raw = getFieldValue(ui, 'userCard');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_USER_CARD;

  const relations: UserCardRelation[] = [];
  const fallbackByKey = new Map(DEFAULT_USER_CARD.relations.map(item => [item.key, item]));
  const seen = new Set<string>();
  const rawRelations = getFieldValue(raw, 'relations');

  if (Array.isArray(rawRelations)) {
    for (const item of rawRelations) {
      if (!item || typeof item !== 'object') continue;
      const key = String(getFieldValue(item, 'key') ?? '').trim().toLowerCase();
      const entity = normalizeEntity(String(getFieldValue(item, 'entity') ?? ''));
      if (!key || !entity || seen.has(key)) continue;

      const base = fallbackByKey.get(key);
      const title = getFieldValue(item, 'title');
      const icon = getFieldValue(item, 'icon');
      const sort = getFieldValue(item, 'sort');
      const desc = getFieldValue(item, 'desc');

      relations.push({
        key,
        title: title ? String(title) : base?.title,
        icon: icon ? String(icon) : base?.icon,
        entity,
        query: mergeQuery(base?.query, normalizeQuery(getFieldValue(item, 'query'))),
        sort: sort ? String(sort) : base?.sort,
        desc: typeof desc === 'boolean' ? desc : base?.desc,
        columns: normalizeList(getFieldValue(item, 'columns')) ?? base?.columns,
        mask: normalizeList(getFieldValue(item, 'mask')) ?? base?.mask
      });
      seen.add(key);
    }
  }

  for (const item of DEFAULT_USER_CARD.relations) {
    if (!seen.has(item.key)) relations.push(item);
  }

  const avatarField = getFieldValue(raw, 'avatarField');
  const titleField = getFieldValue(raw, 'titleField');
  const subtitleField = getFieldValue(raw, 'subtitleField');

  return {
    avatarField: avatarField ? String(avatarField) : DEFAULT_USER_CARD.avatarField,
    titleField: titleField ? String(titleField) : DEFAULT_USER_CARD.titleField,
    subtitleField: subtitleField ? String(subtitleField) : DEFAULT_USER_CARD.subtitleField,
    relations: relations.length ? relations : DEFAULT_USER_CARD.relations
  };
}

/**
 * 替换查询模板中的 {id}
 *
 * @param relation 关联维度
 * @param id 用户主键
 * @returns 查询参数
 */
export function relationQuery(relation: UserCardRelation, id: string | number): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(relation.query ?? {})) {
    result[key] = String(value).replace(/\{id\}/g, String(id));
  }
  return result;
}
