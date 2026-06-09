/**
 * GlobalSearch — Cmd+K / Ctrl+K 唤起的全局搜索浮层（task_006_04）
 *
 * 目标：
 *   - 在任何切面、任何选中状态下都能用同一个快捷键呼出
 *   - 输入即匹配 services.json 中的 name_zh / name_en / description /
 *     capabilities / techStack 字段（substr includes；不引第三方 fuzzy 库）
 *   - 候选列表展示 中文名 + 英文名 + 链阶段
 *   - 回车或点击候选：setService(id) + setFacet('chain') + 关闭浮层
 *   - Esc 关闭
 *
 * 约束：
 *   - 不修改 docs/、src/parser/、src/data/services.json、src/hooks/、
 *     src/data/chain.ts
 *   - 不动 DataFlowChain / ServiceDrillDrawer / WhyBanner / FacetTabBar /
 *     ChainBreadcrumb / RoleServiceMatrix / FutureEfficiencyCard / DomainMap /
 *     MermaidLayeredGraph
 *   - 搜索结果最多 8 条
 *   - 不引第三方 fuzzy 库（用原生 includes 实现）
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import servicesData from '../data/services.json';
import { useServiceState } from '../hooks/useServiceState';

// services.json 中的 TechStack 条目（与 ServiceDrillDrawer 保持一致）
interface TechStackItem {
  category: string;
  value: string;
  raw?: string;
}

// 最小可用 Service 形状（与 ServiceCard / ServiceDrillDrawer 对齐）
interface Service {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  description?: string;
  capabilities?: string[];
  techStack?: TechStackItem[];
}

const serviceList = servicesData as Service[];

/** 命中片段：把命中的子串高亮展示（仅做切分，渲染阶段用 <mark> 包裹） */
function splitHighlight(
  text: string,
  query: string
): Array<{ text: string; hit: boolean }> {
  if (!query) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx < 0) return [{ text, hit: false }];
  return [
    { text: text.slice(0, idx), hit: false },
    { text: text.slice(idx, idx + q.length), hit: true },
    { text: text.slice(idx + q.length), hit: false },
  ];
}

/**
 * 评估某个服务是否匹配 query（任一字段 substr includes 即视为命中）。
 * 命中后给该服务打一个粗略分数，便于排序：
 *   - name_zh / name_en 命中：高分（更显眼）
 *   - description / capabilities / techStack 命中：次分
 */
function scoreService(service: Service, query: string): number {
  if (!query) return 0;
  const q = query.toLowerCase();
  let score = 0;

  if (service.name_zh.toLowerCase().includes(q)) score += 100;
  if (service.name_en.toLowerCase().includes(q)) score += 80;

  if (service.description?.toLowerCase().includes(q)) score += 30;

  if (service.capabilities) {
    for (const cap of service.capabilities) {
      if (cap.toLowerCase().includes(q)) {
        score += 20;
        break;
      }
    }
  }

  if (service.techStack) {
    for (const item of service.techStack) {
      const hay = `${item.category} ${item.value}`.toLowerCase();
      if (hay.includes(q)) {
        score += 10;
        break;
      }
    }
  }

  return score;
}

interface GlobalSearchProps {
  /** 是否在 macOS 上展示 ⌘K，其它平台展示 Ctrl+K */
  shortcutHint?: 'mac' | 'win';
}

export function GlobalSearch({ shortcutHint }: GlobalSearchProps) {
  const { setService, setFacet } = useServiceState();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // 是否 mac：仅用于快捷键提示文案，缺省时自动嗅探
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
  const showMac = (shortcutHint ?? (isMac ? 'mac' : 'win')) === 'mac';

  // 计算匹配结果（最多 8 条，按分数降序 → 同分时按链阶段升序 → 中文名）
  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as Service[];
    const scored = serviceList
      .map((s) => ({ s, score: scoreService(s, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const sa = a.s.chain_stage ?? 999;
        const sb = b.s.chain_stage ?? 999;
        if (sa !== sb) return sa - sb;
        return a.s.name_zh.localeCompare(b.s.name_zh, 'zh-Hans-CN');
      })
      .slice(0, 8)
      .map((x) => x.s);
    return scored;
  }, [query]);

  // query 变化时重置 activeIdx
  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  // 打开浮层：focus 输入框 + 选中已有 query
  useEffect(() => {
    if (open) {
      // 下一帧再 focus，避免初次 mount 时机问题
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open]);

  // 全局快捷键：Cmd+K / Ctrl+K 唤起，Esc 关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // 选中候选：跳转 + 切到 chain 切面 + 关闭
  const choose = useCallback(
    (svc: Service) => {
      setService(svc.id);
      setFacet('chain');
      setOpen(false);
      setQuery('');
    },
    [setService, setFacet]
  );

  // 浮层打开时锁定背景滚动（轻量处理：仅 overflow 抑制）
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // 候选项变化时，确保 active 项滚到视口里
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${activeIdx}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  // 输入框键盘事件：↑/↓ 移动、回车选中
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[activeIdx];
      if (target) choose(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <>
      {/* 顶部入口按钮（点击也可唤起浮层） */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed top-10 right-20 z-40 inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white/90 dark:border-slate-700 dark:bg-slate-800/90 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 shadow-node backdrop-blur hover:bg-white hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        aria-label="打开全局搜索"
        data-testid="global-search-trigger"
      >
        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">搜索</span>
        <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
          {showMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="全局搜索"
          data-testid="global-search"
        >
          {/* 背景遮罩：点击关闭 */}
          <div
            className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          {/* 浮层本体：top-20 + 居中 + 600px 宽 */}
          <div
            className="relative mt-20 w-[600px] max-w-[calc(100vw-2rem)] rounded-node border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 shadow-node"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 输入区 */}
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-700 px-4 py-3">
              <span
                aria-hidden="true"
                className="text-slate-400 dark:text-slate-500 text-sm select-none"
              >
                /
              </span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="搜索服务名、能力、技术栈…"
                className="flex-1 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                aria-label="搜索关键字"
                data-testid="global-search-input"
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
                Esc
              </kbd>
            </div>

            {/* 候选列表 */}
            <ul
              ref={listRef}
              role="listbox"
              aria-label="搜索结果"
              className="max-h-[420px] overflow-y-auto py-1"
              data-testid="global-search-results"
            >
              {results.length === 0 ? (
                <li
                  className="px-4 py-6 text-center text-xs text-slate-400"
                  data-testid="global-search-empty"
                >
                  {query.trim()
                    ? `没有匹配 “${query.trim()}” 的服务`
                    : '输入关键字开始搜索（中文 / 英文 / 能力 / 技术栈）'}
                </li>
              ) : (
                results.map((svc, idx) => {
                  const isActive = idx === activeIdx;
                  const zhParts = splitHighlight(svc.name_zh, query.trim());
                  const enParts = splitHighlight(svc.name_en, query.trim());
                  return (
                    <li
                      key={svc.id}
                      data-idx={idx}
                      role="option"
                      aria-selected={isActive}
                      data-testid="global-search-item"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => choose(svc)}
                      className={[
                        'flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-sm',
                        isActive
                          ? 'bg-amber-50 text-slate-900 dark:bg-amber-900/40 dark:text-slate-100'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700',
                      ].join(' ')}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-svc-zh font-medium leading-tight">
                          {zhParts.map((p, i) =>
                            p.hit ? (
                              <mark
                                key={i}
                                className="rounded bg-amber-200/70 px-0.5 text-slate-900 dark:bg-amber-300/30 dark:text-slate-100"
                              >
                                {p.text}
                              </mark>
                            ) : (
                              <span key={i}>{p.text}</span>
                            )
                          )}
                        </div>
                        <div className="truncate text-svc-en text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                          {enParts.map((p, i) =>
                            p.hit ? (
                              <mark
                                key={i}
                                className="rounded bg-amber-200/70 px-0.5 text-slate-700 dark:bg-amber-300/30 dark:text-slate-200"
                              >
                                {p.text}
                              </mark>
                            ) : (
                              <span key={i}>{p.text}</span>
                            )
                          )}
                        </div>
                      </div>
                      <div
                        className="shrink-0 text-svc-meta text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        aria-label="链阶段"
                      >
                        阶段{svc.chain_stage ?? '—'} {svc.chain_stage_label}
                      </div>
                    </li>
                  );
                })
              )}
            </ul>

            {/* 底部状态栏 */}
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400">
              <span>
                {results.length > 0
                  ? `${results.length} 条结果（最多 8）`
                  : '⌘K / Ctrl K 唤起 · Esc 关闭'}
              </span>
              <span className="flex items-center gap-2">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500">
                  ↑↓
                </kbd>
                <span>选择</span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500">
                  ↵
                </kbd>
                <span>打开</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default GlobalSearch;
