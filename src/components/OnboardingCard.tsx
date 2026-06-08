/**
 * OnboardingCard — CEO 4 步走首屏浮卡
 *
 * 设计要点（DESIGN.md 附录 C）：
 *   - 浮卡定位：fixed right-6 bottom-6，w-[280px]
 *   - 标题："CEO 4 步走"
 *   - 4 步骤列表（业务链 → 角色 → 提效 → 域/架构），每步序号 + 名称 + 一句白话
 *   - "开始"按钮：依次 setFacet('chain') → 'roles' → 'value' → 'domain'，
 *     串联切面，每步间隔展示（按时序串场，最终停在最后一步 'domain'）
 *   - "跳过"按钮：localStorage 标记 'sys_chart_onboarded' = '1'，关闭卡片
 *   - 关闭（X）按钮：与"跳过"行为一致，写入 localStorage 后隐藏
 *   - 白话优先：不出现工程师术语（DESIGN.md 附录 B）
 *
 * 持久化：
 *   - localStorage key: 'sys_chart_onboarded'
 *   - 值 '1' 表示用户已关闭过（不论是跳过还是点 X）
 *
 * 接入方式（在 App.tsx 中）：
 *   - 用 useEffect 检查 localStorage；未 onboarded 渲染 <OnboardingCard />
 *   - App 持有 onboarded 状态，关闭卡片时 setOnboarded(true) 触发卸载
 *   - setFacet 透传自 useServiceState，4 步串场逐步切换切面
 */

import { useState, useRef, useCallback } from 'react';
import type { FacetKey } from '../utils/urlState';

export const ONBOARDED_KEY = 'sys_chart_onboarded';

/**
 * 4 步走配置（与 DESIGN.md 附录 C 严格对齐）
 * - facet 顺序：chain → roles → value → domain
 * - 名称 + 白话简介：白话为主，不出现工程师术语
 */
export interface OnboardingStep {
  /** 切面 key（传给 setFacet） */
  facet: FacetKey;
  /** 步骤序号（1~4） */
  ordinal: number;
  /** 步骤名称（中文） */
  name: string;
  /** 一句白话简介（不出现工程师术语） */
  caption: string;
}

export const ONBOARDING_STEPS: ReadonlyArray<OnboardingStep> = [
  {
    facet: 'chain',
    ordinal: 1,
    name: '看数据流转',
    caption: '我最熟悉的就是这条业务链',
  },
  {
    facet: 'roles',
    ordinal: 2,
    name: '看多角色场景',
    caption: '不同人在这里各取所需',
  },
  {
    facet: 'value',
    ordinal: 3,
    name: '看未来提效',
    caption: '搭好之后能省这么多事',
  },
  {
    facet: 'domain',
    ordinal: 4,
    name: '看业务域',
    caption: '团队怎么组织、各管一摊',
  },
];

interface OnboardingCardProps {
  /** 切面切换函数（来自 useServiceState.setFacet） */
  setFacet: (facet: FacetKey) => void;
  /** 用户关闭（跳过 / 点 X / 完成）后的回调：父级据此卸载卡片 */
  onDismiss: () => void;
}

/**
 * 把 'sys_chart_onboarded' 标记写入 localStorage。
 * 集中在一处便于单测/未来调整持久化策略。
 */
function markOnboarded(): void {
  try {
    window.localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // localStorage 不可用（隐私模式 / Safari 配额）：静默失败
    // 卡片关闭仍由父级 state 兜底
  }
}

/**
 * 读 localStorage 判断是否已 onboarded。
 * 同样 try/catch 保护，避免隐私模式报错。
 */
export function isOnboarded(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function OnboardingCard({ setFacet, onDismiss }: OnboardingCardProps) {
  /** 是否正在按"开始"做 4 步串场（用于禁用按钮） */
  const [running, setRunning] = useState(false);
  /** 防重入：避免 React 18 StrictMode 下 useEffect 双触发 */
  const runIdRef = useRef(0);

  /**
   * 关闭卡片（统一入口）：写 localStorage + 通知父级
   */
  const dismiss = useCallback(() => {
    markOnboarded();
    onDismiss();
  }, [onDismiss]);

  /**
   * 串场执行 4 步走：依次 setFacet，每步停留 900ms 体验"按节奏切换"
   * 终态停在 'domain'；用户可在任何时候点 X / 跳过中止
   *
   * 注：用 setTimeout 链式而非 setInterval —— 简单且天然按序列执行
   */
  const handleStart = useCallback(() => {
    if (running) return;
    setRunning(true);

    const runId = ++runIdRef.current;
    const STEP_INTERVAL_MS = 900;

    ONBOARDING_STEPS.forEach((step, idx) => {
      window.setTimeout(() => {
        // 中途被新流程抢断（极少见），直接放弃
        if (runIdRef.current !== runId) return;
        setFacet(step.facet);

        // 最后一步切换完成后，停 ~600ms 让用户看清再自动关闭
        if (idx === ONBOARDING_STEPS.length - 1) {
          window.setTimeout(() => {
            if (runIdRef.current !== runId) return;
            dismiss();
          }, 600);
        }
      }, STEP_INTERVAL_MS * (idx + 1));
    });
  }, [running, setFacet, dismiss]);

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="CEO 4 步走 onboarding 引导"
      data-onboarding-card="true"
      className={[
        'fixed right-6 bottom-6 z-40',
        'w-[280px]',
        'rounded-node border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 shadow-node',
        'px-4 py-4',
      ].join(' ')}
    >
      {/* 标题 + 关闭 X */}
      <header className="flex items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100 leading-snug">
          CEO 4 步走
        </h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭 onboarding 卡片"
          data-onboarding-close="true"
          className={[
            'shrink-0 -mt-1 -mr-1',
            'w-6 h-6 inline-flex items-center justify-center',
            'rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100',
            'dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-700',
            'text-base leading-none',
            'focus:outline-none focus:ring-2 focus:ring-concept-gold',
          ].join(' ')}
        >
          ×
        </button>
      </header>

      <p className="text-svc-en text-slate-500 dark:text-slate-400 mt-1">
        从你最熟悉的业务链开始，一步步看到组织与技术
      </p>

      {/* 4 步骤列表 */}
      <ol
        className="mt-3 space-y-2"
        aria-label="4 步骤路径"
        data-onboarding-steps="true"
      >
        {ONBOARDING_STEPS.map((step) => (
          <li
            key={step.facet}
            className="flex items-start gap-2"
            data-onboarding-step={step.facet}
          >
            <span
              className={[
                'shrink-0 mt-0.5',
                'inline-flex items-center justify-center',
                'w-5 h-5 rounded-full',
                'bg-concept-gold-soft text-concept-gold border border-concept-gold',
                'text-xs font-semibold',
              ].join(' ')}
              aria-hidden="true"
            >
              {step.ordinal}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-snug">
                {step.name}
              </p>
              <p className="text-svc-meta text-slate-500 dark:text-slate-400 leading-snug">
                {step.caption}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {/* 操作按钮组 */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={handleStart}
          disabled={running}
          aria-label="开始 4 步走串场浏览"
          data-onboarding-start="true"
          className={[
            'flex-1',
            'inline-flex items-center justify-center',
            'px-3 py-1.5 rounded-node',
            'bg-concept-gold text-white text-sm font-medium',
            'hover:opacity-90 active:opacity-80',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            'focus:outline-none focus:ring-2 focus:ring-concept-gold focus:ring-offset-1',
          ].join(' ')}
          style={{ backgroundColor: '#D4AF37' }}
        >
          {running ? '正在切换…' : '开始'}
        </button>
        <button
          type="button"
          onClick={dismiss}
          disabled={running}
          aria-label="跳过 onboarding 引导"
          data-onboarding-skip="true"
          className={[
            'inline-flex items-center justify-center',
            'px-3 py-1.5 rounded-node',
            'border border-slate-300 bg-white text-slate-600 text-sm',
            'dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200',
            'hover:bg-slate-50 active:bg-slate-100',
            'dark:hover:bg-slate-600 dark:active:bg-slate-500',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            'focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-500',
          ].join(' ')}
        >
          跳过
        </button>
      </div>
    </aside>
  );
}

export default OnboardingCard;
