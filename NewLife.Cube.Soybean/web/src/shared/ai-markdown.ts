/**
 * AI 回复渲染：Markdown（marked）+ XSS 过滤（DOMPurify）+ Mermaid 图表懒加载。
 *
 * 与魔方 MVC / Vue 版保持一致：流式期间按 Markdown 增量渲染，回复结束后再把
 * `language-mermaid` 代码块替换为图表，避免逐字重渲染导致图表闪烁。
 */
import { marked } from 'marked';
import DOMPurify from 'dompurify';

/** HTML 转义，用于错误提示等纯文本场景 */
export function escapeHtml(text: string) {
  return String(text ?? '').replace(
    /[&<>"']/g,
    ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!
  );
}

/**
 * 渲染 AI 回复为安全 HTML。
 * AI 输出可能包含原始 HTML，统一经 DOMPurify 过滤，防止 XSS。
 *
 * @param text Markdown 文本
 * @returns 可安全用于 v-html 的 HTML
 */
export function renderMarkdown(text: string): string {
  const source = String(text ?? '');
  if (!source) return '';

  try {
    const html = marked.parse(source, { gfm: true, breaks: true }) as string;
    const safe = DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ['target']
    });
    // 外链统一新窗口打开，避免离开管理后台
    return safe.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ');
  } catch {
    return DOMPurify.sanitize(escapeHtml(source).replace(/\r?\n/g, '<br>'));
  }
}

interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

const DEFAULT_MERMAID_URL = 'https://registry.npmmirror.com/mermaid/11.12.3/files/dist/mermaid.min.js';
let mermaidLoading: Promise<MermaidApi> | null = null;
let mermaidInitialized = false;
let mermaidSeq = 0;

/** 按需加载 Mermaid 脚本并执行一次性初始化（地址来自 /Cube/GetAiConfig 的 MermaidUrl） */
function loadMermaid(url: string): Promise<MermaidApi> {
  const exist = (window as unknown as { mermaid?: MermaidApi }).mermaid;
  if (exist?.render) {
    if (!mermaidInitialized) {
      exist.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'strict' });
      mermaidInitialized = true;
    }
    return Promise.resolve(exist);
  }
  if (mermaidLoading) return mermaidLoading;

  const src = url || DEFAULT_MERMAID_URL;
  mermaidLoading = new Promise<MermaidApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      const api = (window as unknown as { mermaid?: MermaidApi }).mermaid;
      if (!api?.render) {
        mermaidLoading = null;
        reject(new Error(`Mermaid 未暴露全局变量：${src}`));
        return;
      }
      if (!mermaidInitialized) {
        api.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'strict' });
        mermaidInitialized = true;
      }
      resolve(api);
    };
    script.onerror = () => {
      mermaidLoading = null;
      reject(new Error(`Mermaid 加载失败：${src}`));
    };
    document.head.appendChild(script);
  });

  return mermaidLoading;
}

/**
 * 把容器内的 `language-mermaid` 代码块渲染为 SVG 图表。
 * 加载或渲染失败时保留源码展示，不阻断对话。
 *
 * @param container 消息容器
 * @param url Mermaid 脚本地址（来自 GetAiConfig）
 */
export async function renderMermaidBlocks(container: HTMLElement | null | undefined, url = ''): Promise<void> {
  if (!container) return;

  const codes = Array.from(container.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (!codes.length) return;

  let mermaid: MermaidApi;
  try {
    mermaid = await loadMermaid(url);
  } catch {
    return;
  }

  for (const code of codes) {
    const pre = code.parentElement;
    const source = code.textContent || '';
    if (pre && pre.dataset.mermaidRendered !== '1' && pre.dataset.mermaidError !== '1' && source.trim()) {
      mermaidSeq += 1;
      try {
        // eslint-disable-next-line no-await-in-loop
        const { svg } = await mermaid.render(`ai-mermaid-${mermaidSeq}`, source);
        const holder = document.createElement('div');
        holder.className = 'ai-mermaid';
        holder.innerHTML = svg || '';
        pre.dataset.mermaidRendered = '1';
        pre.replaceWith(holder);
      } catch {
        // 渲染失败保留源码，便于用户复制或修正
        pre.dataset.mermaidError = '1';
      }
    }
  }
}
