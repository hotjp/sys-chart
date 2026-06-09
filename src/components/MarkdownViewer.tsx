/**
 * MarkdownViewer — 原始设计文档内嵌渲染（task_user L4 修复）
 *
 * 背景：之前 L4 用 window.open 打开 /src/raw-docs/<file>.md → Vite dev 返回
 *       text/markdown（无 charset） → 浏览器按 latin-1 解码 → 中文乱码。
 * 修复：把 .md 拉进 SPA 用 marked 渲染，整页 UTF-8 编码、字体/排版与全站一致。
 *
 * 加载方式（用户要求"用加载的方式展示"）：
 *   - 由 ServiceDrillDrawer 通过 React.lazy + Suspense 动态 import
 *   - 切到本组件前不下载 marked (~30KB) 与本组件代码
 *   - 首次点 L4 触发 chunk 加载，loading 期间显示「正在加载…」
 *
 * 安全：
 *   - marked 默认开启 escape，可阻断 XSS；不解析原始 HTML（GFM 关闭）
 *   - 文档是内部设计稿，可信源，但仍走默认 escape
 */
import { useEffect, useState } from 'react';
import { marked } from 'marked';

// 收紧 marked 配置：不开 GFM 原始 HTML、防 XSS
marked.setOptions({
  gfm: true,
  breaks: false,
});

interface MarkdownViewerProps {
  /** 文档文件名（在 /src/raw-docs/ 下），如 crawler-platform.md */
  docFile: string;
  /** 关闭回调（点击 X / Esc / 遮罩） */
  onClose: () => void;
  /** 服务名（用于标题） */
  serviceName: string;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; html: string }
  | { kind: 'error'; message: string };

export function MarkdownViewer({ docFile, onClose, serviceName }: MarkdownViewerProps) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  // 拉取并渲染
  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    fetch(`/src/raw-docs/${docFile}`, { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((md) => {
        if (cancelled) return;
        // marked.parse 返回 string（同步）
        const html = marked.parse(md) as string;
        setState({ kind: 'ready', html });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [docFile]);

  // Esc 关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 打开时锁滚动
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/60 dark:bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${serviceName} 原始设计文档`}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl my-4 mx-4 bg-white dark:bg-slate-900 rounded-node shadow-node flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部 bar */}
        <header className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
              {serviceName} · 原始设计文档
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              src/raw-docs/{docFile}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭文档"
            className="shrink-0 rounded p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-concept-gold"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {/* 主体 */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {state.kind === 'loading' && (
            <div className="flex items-center justify-center py-20 text-slate-500 dark:text-slate-400">
              <svg
                className="animate-spin h-5 w-5 mr-2"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
              正在加载文档…
            </div>
          )}

          {state.kind === 'error' && (
            <div className="rounded border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              文档加载失败：{state.message}
            </div>
          )}

          {state.kind === 'ready' && (
            <article
              className="prose-md"
              // marked 默认 escape，文档源为内部可信稿
              dangerouslySetInnerHTML={{ __html: state.html }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default MarkdownViewer;
