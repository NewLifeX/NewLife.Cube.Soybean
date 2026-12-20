/** 本人数据导出接口：只返回当前登录用户，后端不接受 userId 参数 */
export const PERSONAL_DATA_URL = '/Admin/User/ExportData';

/** 从 Content-Disposition 中解析下载文件名，兼容 filename 与 filename* */
export function resolveDownloadFilename(disposition: string | null | undefined, fallback = 'personal-data.json'): string {
  const text = String(disposition ?? '');
  let name = '';

  const extended = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(text);
  if (extended?.[1]) {
    try {
      name = decodeURIComponent(extended[1].trim().replace(/^"|"$/g, ''));
    } catch {
      name = extended[1].trim().replace(/^"|"$/g, '');
    }
  }
  if (!name) {
    const normal = /filename\s*=\s*"?([^";]+)"?/i.exec(text);
    if (normal?.[1]) name = normal[1].trim();
  }

  // 去掉路径与非法字符，避免响应头把文件写到别的目录
  name = name.replace(/^.*[\\/]/, '').replace(/[\\/:*?"<>|\r\n]/g, '_').trim();
  return name || fallback;
}

/** 判断导出结果是否为可下载的非空二进制内容 */
export function isDownloadableBlob(value: unknown): value is Blob {
  return typeof Blob !== 'undefined' && value instanceof Blob && value.size > 0;
}

/** 用临时对象地址触发浏览器下载，并立即释放地址 */
export function saveBlob(blob: Blob, filename: string): void {
  if (!isDownloadableBlob(blob)) throw new Error('empty export');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
