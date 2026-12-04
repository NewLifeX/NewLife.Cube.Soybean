/**
 * 站内信（/Notify/*）数据归一、SSE 实时流与轮询降级。
 *
 * 端点契约见 `Doc/Api/通知接口.md`：
 * - `GET /Notify/Count`、`GET /Notify/Recent?size=`、`GET /Notify/List`
 * - `POST /Notify/StreamTicket` → `GET /Notify/Stream?ticket=&lastId=`
 *
 * 访问令牌不进入 URL：SSE 使用一次性票据；连接失败自动指数退避重连，
 * 连续失败后由调用方降级为 60 秒轮询。
 */
import { getFieldValue } from './field-lookup';

/** 站内信条目 */
export interface NotifyItem {
  /** 记录编号 */
  id: string;
  /** 业务编号（团队共享消息按它聚合） */
  bizId: string;
  /** 是否团队共享 */
  shared: boolean;
  /** 标题 */
  title: string;
  /** 正文 */
  content: string;
  /** 分类 */
  category: string;
  /** 级别 */
  level: string;
  /** 点击跳转地址 */
  link: string;
  /** 是否已读 */
  read: boolean;
  /** 阅读时间 */
  readTime: string;
  /** 是否已处理 */
  handled: boolean;
  /** 处理时间 */
  handledTime: string;
  /** 创建时间 */
  createTime: string;
}

/** 把后端可能的大小写/数值布尔归一 */
function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/**
 * 逐层拆开 axios 响应与 `{ code, message, data }` 信封，取业务数据。
 *
 * 共享包 `cubeApi.client` 默认返回完整 axios 响应，服务层封装又可能已经拆过一层；
 * 这里统一循环到没有 `data` 包装为止，兼容两种调用方式。
 *
 * @param payload 接口响应或 data
 * @returns 业务数据
 */
export function unwrapNotifyPayload(payload: unknown): unknown {
  let value = payload;
  for (let i = 0; i < 3; i++) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) break;
    const next = getFieldValue(value, 'data');
    if (next === undefined || next === null) break;
    value = next;
  }
  return value;
}

/**
 * 归一单条站内信
 *
 * @param raw 后端条目
 * @returns 归一后的条目
 */
export function normalizeNotifyItem(raw: unknown): NotifyItem {
  return {
    id: String(getFieldValue(raw, 'id') ?? ''),
    bizId: String(getFieldValue(raw, 'bizId') ?? ''),
    shared: toBoolean(getFieldValue(raw, 'shared')),
    title: String(getFieldValue(raw, 'title') ?? ''),
    content: String(getFieldValue(raw, 'content') ?? ''),
    category: String(getFieldValue(raw, 'category') ?? ''),
    level: String(getFieldValue(raw, 'level') ?? 'Info'),
    link: String(getFieldValue(raw, 'link') ?? ''),
    read: toBoolean(getFieldValue(raw, 'read')),
    readTime: String(getFieldValue(raw, 'readTime') ?? ''),
    handled: toBoolean(getFieldValue(raw, 'handled')),
    handledTime: String(getFieldValue(raw, 'handledTime') ?? ''),
    createTime: String(getFieldValue(raw, 'createTime') ?? '')
  };
}

/**
 * 归一列表：兼容数组、`{ items }` 与统一信封
 *
 * @param payload 接口响应或 data
 * @returns 条目列表
 */
export function normalizeNotifyList(payload: unknown): NotifyItem[] {
  const data = unwrapNotifyPayload(payload);
  const list = Array.isArray(data)
    ? data
    : Array.isArray(getFieldValue(data, 'items'))
      ? (getFieldValue(data, 'items') as unknown[])
      : [];
  return list.map(normalizeNotifyItem);
}

/**
 * 从 `{ count }` 响应中取未读数
 *
 * @param payload 接口响应或 data
 * @returns 未读数
 */
export function parseUnreadCount(payload: unknown): number {
  const data = unwrapNotifyPayload(payload);
  const value = Number(getFieldValue(data, 'count'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** SSE 事件 */
export interface NotifyStreamEvent {
  /** 事件名（notification/count） */
  event: string;
  /** 事件数据（已解析 JSON，失败时为原始文本） */
  data: unknown;
  /** 事件编号 */
  id: string;
}

/**
 * 解析一个 SSE 事件块（`event:`/`id:`/`data:` 多行）
 *
 * @param block 以空行分隔的事件块
 * @returns 事件；无数据时返回 null
 */
export function parseSseBlock(block: string): NotifyStreamEvent | null {
  const lines = String(block ?? '').split(/\r?\n/);
  let event = 'message';
  let id = '';
  const data: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const index = line.indexOf(':');
    const field = index < 0 ? line : line.slice(0, index);
    const value = index < 0 ? '' : line.slice(index + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'id') id = value;
    else if (field === 'data') data.push(value);
  }

  if (!data.length) return null;
  const text = data.join('\n');
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // 非 JSON 的 data 原样返回
  }
  return { event, data: parsed, id };
}

/** 通知实时流选项 */
export interface NotifyStreamOptions {
  /** 站点根路径（兼容子目录部署），默认 `import.meta.env.BASE_URL` */
  baseUrl?: string;
  /** 签发票据 */
  issueTicket: () => Promise<string>;
  /** 新站内信 */
  onItem: (item: NotifyItem) => void;
  /** 未读数变化 */
  onCount: (count: number) => void;
  /** 连接状态变化 */
  onStatus?: (status: 'connecting' | 'connected' | 'fallback') => void;
  /** 最后一条编号（断线续传） */
  lastId?: () => string;
}

/** 通知实时流句柄 */
export interface NotifyStreamHandle {
  /** 主动关闭（不再重连） */
  close: () => void;
  /** 当前是否已连接 */
  connected: () => boolean;
}

/**
 * 建立 SSE 实时通知流：票据鉴权、指数退避重连、连续失败返回 false 触发轮询降级
 *
 * @param options 连接选项
 * @returns 句柄
 */
export function createNotifyStream(options: NotifyStreamOptions): NotifyStreamHandle {
  const base = (options.baseUrl ?? (import.meta.env.BASE_URL || '/')).replace(/\/+$/, '');
  let source: EventSource | null = null;
  let closed = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isConnected = false;

  const status = (value: 'connecting' | 'connected' | 'fallback') => options.onStatus?.(value);

  async function connect() {
    if (closed) return;
    status('connecting');
    try {
      const ticket = await options.issueTicket();
      if (closed) return;
      if (!ticket) throw new Error('empty ticket');

      const lastId = options.lastId?.() || '';
      const url = `${base}/Notify/Stream?ticket=${encodeURIComponent(ticket)}${lastId ? `&lastId=${encodeURIComponent(lastId)}` : ''}`;
      source = new EventSource(url, { withCredentials: true });

      source.addEventListener('notification', event => {
        const parsed = parseSseBlock(`event: notification\ndata: ${(event as MessageEvent).data}`);
        if (!parsed) return;
        options.onItem(normalizeNotifyItem(parsed.data));
      });

      source.addEventListener('count', event => {
        const parsed = parseSseBlock(`event: count\ndata: ${(event as MessageEvent).data}`);
        if (!parsed) return;
        const data = parsed.data as Record<string, unknown>;
        options.onCount(Number(getFieldValue(data, 'count') ?? 0) || 0);
      });

      source.onopen = () => {
        retry = 0;
        isConnected = true;
        status('connected');
      };

      source.onerror = () => {
        isConnected = false;
        source?.close();
        source = null;
        if (closed) return;

        retry += 1;
        if (retry >= 3) {
          status('fallback');
          return;
        }
        timer = setTimeout(connect, Math.min(30_000, 3000 * 2 ** (retry - 1)));
      };
    } catch {
      retry += 1;
      if (retry >= 3) {
        status('fallback');
        return;
      }
      timer = setTimeout(connect, Math.min(30_000, 3000 * 2 ** (retry - 1)));
    }
  }

  void connect();

  return {
    close() {
      closed = true;
      isConnected = false;
      if (timer) clearTimeout(timer);
      source?.close();
      source = null;
    },
    connected: () => isConnected
  };
}

/** 分类显示名（词表键） */
export const NOTIFY_CATEGORIES = ['System', 'Business', 'Security', 'Task', 'Marketing'] as const;

/** 渠道显示名（词表键） */
export const NOTIFY_CHANNELS = ['InApp', 'Mail', 'Sms', 'AppPush'] as const;

/** 渠道 → 词表键 */
export const NOTIFY_CHANNEL_LABELS: Record<string, string> = {
  InApp: 'page.notify.channelInApp',
  Mail: 'page.notify.channelMail',
  Sms: 'page.notify.channelSms',
  AppPush: 'page.notify.channelAppPush'
};

/** 分类 → 词表键 */
export const NOTIFY_CATEGORY_LABELS: Record<string, string> = {
  System: 'page.notify.categorySystem',
  Business: 'page.notify.categoryBusiness',
  Security: 'page.notify.categorySecurity',
  Task: 'page.notify.categoryTask',
  Marketing: 'page.notify.categoryMarketing'
};
