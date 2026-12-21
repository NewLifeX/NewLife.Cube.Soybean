import { createCubeApi } from '@newlifex/cube';
import type { UserInfo } from '@newlifex/cube';
import { localStg } from '@/utils/storage';
import { $t } from '@/locales';

/**
 * 魔方 API 客户端
 *
 * 复用 @newlifex/cube：实体/页面接口带 `/api` 前缀，认证与菜单等
 * 服务接口（/Auth、/Cube、/Sso 等）直接走同源根路径。
 * Token 统一存放在 soybean 的 localStg 中（key: token / refreshToken）。
 */
export const cubeApi = createCubeApi({
  baseURL: '/api',
  // 魔方后端要求 bearer 前缀；Cookie 与 Authorization 双通道，/Cube/MenuTree 等 MVC 动作依赖登录 Cookie
  tokenHeaderPrefix: 'bearer ',
  withCredentials: true,
  tokenStorage: {
    getToken: () => localStg.get('token') || null,
    setToken: token => localStg.set('token', token),
    clearToken: () => localStg.remove('token')
  },
  additionalRequestHeaders: () => ({ 'Accept-Language': localStg.get('lang') || 'zh-CN' }),
  // 字段元数据含本地化标题，切换语言后需重新拉取
  metaCacheScope: () => `${localStg.get('token') || ''}|${localStg.get('lang') || 'zh-CN'}`,
  onUnauthorized: async () => {
    const { useAuthStore } = await import('@/store/modules/auth');
    await useAuthStore().resetStore();
  },
  onBusinessError: (_code, message) => {
    window.$message?.error(message);
  },
  onFieldError: fieldErrors => {
    window.$message?.error(fieldErrors.map(e => e.message).join('；'));
  }
});

interface RequestErrorInfo {
  name?: string;
  message?: string;
  config?: { silent?: boolean };
  response?: {
    status?: number;
    data?: unknown;
    requestMessage?: string;
  };
}

/** 全局 HTTP/网络错误提示；携带 silent 的请求由调用方自行静默回退 */
function showRequestError(error: RequestErrorInfo) {
  if (error.name === 'ApiError' || error.config?.silent === true) return;

  const response = error.response;
  if (response?.status === 401) return;

  const body =
    response?.data && typeof response.data === 'object'
      ? (response.data as { code?: number; message?: string; description?: string; content?: string; detailsMessage?: string })
      : undefined;
  if (response?.status === 403) {
    window.$message?.error($t('request.forbidden'));
    return;
  }
  if (response?.status === 429) {
    window.$message?.error($t('request.tooManyRequests'));
    return;
  }

  let message = error.message || 'Network Error';
  let description = response?.requestMessage || '';
  if (body) {
    description = body.description || body.content || description;
    if (typeof body.code === 'number' && body.code > 200) {
      message = body.message || String(body.code) || '操作失败';
    }
    if (typeof body.detailsMessage === 'string') description += `\n${body.detailsMessage}`;
  }
  window.$message?.error(description ? `${message}\n${description}` : message);
}

cubeApi.client.interceptors.response.use(undefined, error => {
  showRequestError(error as RequestErrorInfo);
  return Promise.reject(error);
});

/**
 * 发送不弹出全局错误提示的 GET 请求，失败由调用方静默回退。
 *
 * @param url 相对地址（不含 /api 前缀）
 * @returns 原始 Axios 响应
 */
export function getRequestSilently(url: string): Promise<unknown> {
  return cubeApi.client.get(url, { silent: true } as Parameters<typeof cubeApi.client.get>[1]);
}

/** 当前登录用户信息（魔方 /Auth/Info 原始结构） */
export type CubeUserInfo = UserInfo;
