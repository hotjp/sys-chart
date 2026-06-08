/**
 * FutureEfficiencyCard — 未来提效场景卡（DESIGN.md §6）
 *
 * 切面 3「未来提效场景」的核心叙事组件。
 * 每张卡片对应一个 CEO 看得懂的具体场景：
 *   - 标题
 *   - 左栏"过去怎么干"  →  右栏"未来怎么干"
 *   - 底部"关键节省"一行
 *   - 展开后：步骤条，每个步骤是 chip `[阶段3 调度]` + action 文字
 *
 * 与下钻的衔接（DESIGN.md §6.3）：
 *   - 展开后的步骤条中，"阶段N" chip 可点击 → onStageClick(stage)
 *     父级（App）通常会同时切 facet=chain 并把链路图滚动到该阶段。
 *
 * 视觉锚点：
 *   - 白底 + 圆角 8px（rounded-node）+ 柔和阴影（shadow-node）
 *   - 标题用 text-base font-medium（业务语言）
 *   - 过去栏：浅灰底 slate-50（"过去时"）
 *   - 未来栏：浅金底 concept-gold-soft（"未来时"，与"舆情判断"主概念同色系呼应）
 *   - 中间用 → 箭头分隔（视觉锚点，提示"过去→未来"的方向）
 *
 * 受控要点：
 *   - expanded 状态可由父级通过 `initiallyExpanded` 控制默认展开；
 *     组件内部维护 `expanded` 受控切换（无外部 onExpandedChange）
 *   - 当 scenario.steps 缺失或为空时，折叠区显示"暂无完整流程对比"占位
 */

import { useState } from 'react';

/** 一个具体场景的完整数据契约（与 task_004_05 scenarios.json 对齐） */
export interface Scenario {
  id: string;
  /** 场景标题（如：接入一条新业务线） */
  title: string;
  /** 过去怎么干（一句话） */
  past: string;
  /** 未来怎么干（一句话） */
  future: string;
  /** 关键节省（一句话） */
  saving: string;
  /** 展开后的步骤对比；缺失时折叠区降级为"暂无完整流程对比" */
  steps?: { stage: number; stageLabel: string; action: string }[];
}

interface FutureEfficiencyCardProps {
  scenario: Scenario;
  /**
   * 点击步骤条中的"阶段N" chip 时回调。
   * 父级可借此切到切面 1（数据流转）并把链路图滚动到对应阶段。
   */
  onStageClick?: (stage: number) => void;
  /** 是否默认展开折叠区（默认 false） */
  initiallyExpanded?: boolean;
}

/**
 * 阶段 chip 颜色：与 chain.ts 7 阶段按 dataState 视觉锚点保持视觉一致。
 * 这里只取中性色调（slate），避免与链路图"金框/客户"等强语义冲突。
 *
 * - `interactive=true`  → 可点击跳切面 1（hover/focus 状态更明显）
 * - `interactive=false` → 纯展示 chip（无 hover 反馈，避免误导）
 */
function stageChipCls(interactive: boolean): string {
  const base =
    'inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';
  if (!interactive) {
    return base;
  }
  return (
    base +
    ' cursor-pointer transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400' +
    ' dark:hover:border-amber-500 dark:hover:bg-amber-900/30 dark:hover:text-amber-200'
  );
}

/**
 * 未来提效场景卡（DESIGN.md §6.1 + §6.3）
 */
export function FutureEfficiencyCard({
  scenario,
  onStageClick,
  initiallyExpanded = false,
}: FutureEfficiencyCardProps) {
  const [expanded, setExpanded] = useState<boolean>(initiallyExpanded);

  const hasSteps = Array.isArray(scenario.steps) && scenario.steps.length > 0;

  const toggle = () => setExpanded((v) => !v);

  const handleStageChipClick = (stage: number) => {
    // 透传给父级（App.tsx），由父级决定切面/滚动行为；
    // 这里不做任何 facet 切换，纯组件层只负责"上报"语义。
    onStageClick?.(stage);
  };

  // 阶段 chip 是否可点击：仅当父级注入 onStageClick 时才视为可交互；
  // 这样无 onStageClick 的用法（如 Storybook 隔离渲染）下，chip 不会"假可点"。
  const chipInteractive = typeof onStageClick === 'function';

  return (
    <article
      className="rounded-node border border-slate-200 bg-white dark:bg-slate-800 dark:border-slate-700 shadow-node p-5"
      data-scenario-id={scenario.id}
      data-scenario-expanded={expanded ? 'true' : 'false'}
    >
      {/* ─── 标题行 ──────────────────────────────────────────── */}
      <header className="mb-4 flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 leading-snug">
          {scenario.title}
        </h3>
        {/* 折叠/展开开关：仅在有 steps 时显示，避免无意义的按钮 */}
        {hasSteps && (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-controls={`scenario-steps-${scenario.id}`}
            className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[12px] text-slate-600 hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-600"
          >
            {expanded ? '收起' : '展开流程'}
          </button>
        )}
      </header>

      {/* ─── 过去 vs 未来 两栏对比（DESIGN.md §6.1） ──────────────── */}
      <div
        className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-stretch"
        role="group"
        aria-label={`${scenario.title} · 过去 vs 未来对比`}
      >
        {/* 左栏：过去（灰底） */}
        <div
          className="rounded-md bg-slate-50 dark:bg-slate-900/40 px-4 py-3"
          data-scenario-col="past"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            过去怎么干
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
            {scenario.past}
          </p>
        </div>

        {/* 中间箭头（视觉锚点：过去 → 未来） */}
        <div
          className="flex items-center justify-center text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        >
          <span className="text-lg font-semibold">→</span>
        </div>

        {/* 右栏：未来（浅金底，呼应"舆情判断"主概念色系） */}
        <div
          className="rounded-md bg-concept-gold-soft dark:bg-amber-900/30 px-4 py-3"
          data-scenario-col="future"
        >
          <div
            className="text-[11px] font-medium uppercase tracking-wider dark:text-amber-300"
            style={{ color: '#B8860B' }}
          >
            未来怎么干
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800 dark:text-slate-100">
            {scenario.future}
          </p>
        </div>
      </div>

      {/* ─── 关键节省：底部一行（DESIGN.md §6.1） ───────────────── */}
      <div
        className="mt-4 flex items-baseline gap-2 border-t border-slate-100 dark:border-slate-700 pt-3"
        data-scenario-saving
      >
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          关键节省
        </span>
        <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
          {scenario.saving}
        </span>
      </div>

      {/* ─── 展开区：完整流程对比（DESIGN.md §6.3） ──────────────── */}
      {hasSteps && expanded && (
        <section
          id={`scenario-steps-${scenario.id}`}
          className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-4"
          data-scenario-steps
          aria-label={`${scenario.title} · 完整流程对比`}
        >
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            完整流程对比 · 点阶段名跳到链路
          </div>
          <ol className="space-y-2">
            {scenario.steps!.map((step, idx) => (
              <li
                key={`${step.stage}-${idx}`}
                className="flex items-start gap-3 rounded-md border border-slate-100 bg-white dark:border-slate-700 dark:bg-slate-900/40 px-3 py-2"
              >
                {/* 阶段 chip：可点击跳到切面 1 链路对应阶段
                    （DESIGN.md §6.3："每一步点开可看到是切面 1 数据流的哪一阶段"） */}
                {chipInteractive ? (
                  <button
                    type="button"
                    onClick={() => handleStageChipClick(step.stage)}
                    className={stageChipCls(true)}
                    title={`跳到切面 1 · 阶段${step.stage} ${step.stageLabel}`}
                    aria-label={`跳到切面 1 · 阶段${step.stage} ${step.stageLabel}`}
                    data-scenario-step-chip
                    data-stage={step.stage}
                  >
                    <span className="text-slate-400 dark:text-slate-500">阶段</span>
                    <span className="text-slate-700 dark:text-slate-200">{step.stage}</span>
                    <span className="text-slate-500 dark:text-slate-400">·</span>
                    <span className="text-slate-700 dark:text-slate-200">{step.stageLabel}</span>
                    {/* 跳切面提示箭头：让 CEO 一眼看出"点了会跳" */}
                    <span aria-hidden="true" className="ml-0.5 text-amber-500">
                      ↗
                    </span>
                  </button>
                ) : (
                  <span
                    className={stageChipCls(false)}
                    aria-label={`阶段${step.stage} ${step.stageLabel}`}
                    data-scenario-step-chip
                    data-stage={step.stage}
                  >
                    <span className="text-slate-400 dark:text-slate-500">阶段</span>
                    <span className="text-slate-700 dark:text-slate-200">{step.stage}</span>
                    <span className="text-slate-500 dark:text-slate-400">·</span>
                    <span className="text-slate-700 dark:text-slate-200">{step.stageLabel}</span>
                  </span>
                )}
                {/* 动作描述 */}
                <p className="flex-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
                  {step.action}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ─── 无步骤时的降级占位（DESIGN.md §6.3 兜底） ────────────── */}
      {hasSteps && !expanded && null}
      {!hasSteps && (
        <p
          className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-3 text-[12px] text-slate-400 dark:text-slate-500"
          data-scenario-empty
        >
          暂无完整流程对比
        </p>
      )}
    </article>
  );
}

export default FutureEfficiencyCard;
