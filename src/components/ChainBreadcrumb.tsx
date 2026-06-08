/**
 * ChainBreadcrumb — Drawer 顶部面包屑
 *
 * 与 DESIGN.md §4.4 关键交互规则 + §9.1 跨切面穿越保持一致：
 *   - 4 段拼装：`切面1 数据流转 / 阶段5 标签化 / 标签感知 / L3 技术`
 *   - 分隔符：` / `（带空格，浅灰小字）
 *   - 当前段（最后一段，level 段）金色高亮
 *   - 点任一段可触发 onClose（关 Drawer 的快捷方式）
 *
 * 设计要点：
 *   - facet 切面按 DESIGN.md §2 顺序固定 1~5 编号
 *   - stageLabel 来自 service.chain_stage + chain_stage_label（可选）
 *   - level 显示文本按 DESIGN.md §4.5 层级色阶
 *     L1 业务 / L2 关系 / L3 技术 / L4 文档
 */

import type { FacetKey, DrillLevel } from '../hooks/useServiceState';

export interface ChainBreadcrumbProps {
  /** 当前切面（5 选 1），决定第一段"切面N 名称"。 */
  facet: FacetKey;
  /** 阶段段文本，如 "阶段5 标签化"；不在数据流中的服务可不传。 */
  stageLabel?: string;
  /** 服务名（中文），如 "标签感知"。 */
  serviceName?: string;
  /** 当前下钻层级；最后一段文本由此决定。 */
  level: DrillLevel;
  /** 点任一段触发（关 Drawer 的快捷方式）。 */
  onClose?: () => void;
}

/** 切面 → 编号 + 中文名（与 DESIGN.md §2 五大切面一致） */
const FACET_LABELS: Record<FacetKey, { index: number; label: string }> = {
  chain: { index: 1, label: '数据流转' },
  roles: { index: 2, label: '多角色多场景' },
  value: { index: 3, label: '未来提效场景' },
  domain: { index: 4, label: '业务域划分' },
  arch: { index: 5, label: '架构总览' },
};

/** 层级 → 展示文本（与 DESIGN.md §4.5 层级命名一致） */
const LEVEL_LABELS: Record<DrillLevel, string> = {
  0: 'L0 悬停',
  1: 'L1 业务',
  2: 'L2 关系',
  3: 'L3 技术',
  4: 'L4 文档',
};

export function ChainBreadcrumb({
  facet,
  stageLabel,
  serviceName,
  level,
  onClose,
}: ChainBreadcrumbProps) {
  const facetInfo = FACET_LABELS[facet];

  // 拼装段：[切面, 阶段(可选), 服务(可选), 层级]
  const segments: string[] = [`切面${facetInfo.index} ${facetInfo.label}`];
  if (stageLabel) segments.push(stageLabel);
  if (serviceName) segments.push(serviceName);
  segments.push(LEVEL_LABELS[level]);

  const lastIdx = segments.length - 1;

  return (
    <nav
      className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-6 py-1.5 shrink-0"
      aria-label="当前位置面包屑"
      data-testid="chain-breadcrumb"
    >
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        {segments.map((seg, idx) => {
          const isCurrent = idx === lastIdx;
          return (
            <li key={idx} className="flex items-center gap-x-1">
              {idx > 0 && (
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 select-none">
                  /
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={!onClose}
                className={[
                  'rounded px-1 py-0.5 transition-colors leading-tight',
                  isCurrent
                    ? 'text-[#D4AF37] font-semibold bg-amber-50/60 dark:bg-amber-900/40'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700',
                  !onClose ? 'cursor-default' : 'cursor-pointer',
                ].join(' ')}
                aria-current={isCurrent ? 'page' : undefined}
                title={onClose ? `点击关闭 Drawer · ${seg}` : seg}
              >
                {seg}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default ChainBreadcrumb;
