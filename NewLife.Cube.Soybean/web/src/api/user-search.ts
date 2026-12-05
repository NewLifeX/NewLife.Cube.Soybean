/**
 * 用户模糊搜索（服务路由 `/Cube/UserSearch`）
 *
 * 用于日志等大基数关联字段：只取前 20 条建议，不预加载全量用户。
 */
import { getServiceBaseUrl } from '@newlifex/cube';
import { type UserSearchOption, unwrapUserSearchResponse } from '@/shared/user-search';
import { cubeApi } from './cube';

/**
 * 服务接口 baseURL
 *
 * 实体接口 baseURL 带 `/api` 前缀（见 api/cube.ts），而 `/Cube/UserSearch` 是服务动作，
 * 后端路由不带 `/api`，需用 getServiceBaseUrl 去掉前缀。
 */
function serviceBaseUrl() {
  return getServiceBaseUrl(cubeApi.client.defaults.baseURL || '/api');
}

/**
 * 按关键字远程模糊搜索用户；空关键字返回前 20 条建议
 *
 * @param keyword 用户名/昵称/手机号关键字
 * @returns 用户下拉选项
 */
export async function searchUsers(keyword?: string): Promise<UserSearchOption[]> {
  const res = await cubeApi.client.get('/Cube/UserSearch', {
    baseURL: serviceBaseUrl(),
    params: { key: keyword?.trim() || undefined }
  });

  return unwrapUserSearchResponse(res);
}
