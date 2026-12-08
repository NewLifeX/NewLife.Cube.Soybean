/**
 * 关联字段远程候选请求（对齐 SPA-20r）。
 *
 * 用户走 `/Cube/UserSearch`（服务路由，不带 `/api` 前缀），
 * 其它实体走 `/api/{entity}?q=` 列表接口取前 20 条；两者响应都归一成下拉选项。
 */
import { getServiceBaseUrl } from '@newlifex/cube';
import { MAP_SEARCH_LIMIT, resolveMapSearchSource, toMapSearchOptions } from '@/shared/map-provider';
import type { MapProviderMeta, MapSearchOption } from '@/shared/map-provider';
import { cubeApi } from './cube';

/** 服务路由 baseURL（去掉实体接口的 `/api` 前缀） */
function serviceBaseUrl() {
  return getServiceBaseUrl(cubeApi.client.defaults.baseURL || '/api');
}

/** 拆掉 axios 响应与 `{ code, message, data }` 信封 */
function unwrap(payload: unknown): unknown {
  let value = payload;
  for (let i = 0; i < 3; i += 1) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) break;
    const next = (value as { data?: unknown }).data;
    if (next === undefined || next === null) break;
    value = next;
  }
  return value;
}

/** 结果行：列表接口可能直接数组，也可能包在 `list` / `dataTable` 里 */
function rowsOf(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  return record.list ?? record.dataTable ?? record.rows ?? record.items ?? [];
}

/**
 * 按关键字检索关联表候选。
 *
 * @param provider 关联表信息（`/meta.search` 的 `mapProvider`）
 * @param keyword 关键字
 * @returns 下拉选项（最多 20 条）
 */
export async function searchMapOptions(
  provider: MapProviderMeta | null | undefined,
  keyword?: string
): Promise<MapSearchOption[]> {
  const source = resolveMapSearchSource(provider);
  if (!source) return [];

  const text = keyword?.trim() || undefined;
  const params: Record<string, unknown> = { [source.keywordParam]: text };
  if (source.withPageSize) params.pageSize = MAP_SEARCH_LIMIT;

  const res = await cubeApi.client.get(source.url, {
    baseURL: source.keywordParam === 'key' ? serviceBaseUrl() : undefined,
    params
  });

  return toMapSearchOptions(rowsOf(unwrap(res)), provider);
}
