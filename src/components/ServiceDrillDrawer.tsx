/**
 * ServiceDrillDrawer — 服务节点 5 级下钻 Drawer（L1 业务视图，默认）
 *
 * 与 DESIGN.md §4.3 / §4.4 / §12.2 一致：
 *   - 右侧滑出（fixed right-0 top-0 h-full w-[480px]）
 *   - 顶部：服务中文名 + 英文名 + 关闭按钮（X）
 *   - L1 区块（浅色 bg-[#F8FAFC]）：
 *       📍 所属链路阶段：{chain_stage} / 7（{chain_stage_label}）
 *       🏷️ 所属业务域：{domain_label}
 *       🎯 中台角色：{role_in_midplatform}
 *       ✨ 接入它能省什么：{access_value.map 渲染 bullet}
 *   - 底部：3 个 L2/L3/L4 入口按钮（占位，下一 task 接）
 *
 * 本任务（task_003_05）只交付 L1，L2/L3/L4 入口按钮先放占位。
 */

import type { DrillLevel } from '../hooks/useServiceState';

export interface DrillService {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  domain: string;
  domain_label: string;
  in_chain_concept: string | null;
  role_in_midplatform: string;
  access_value: string[];
}

interface ServiceDrillDrawerProps {
  /** 当前选中的服务；null 时 Drawer 隐藏。 */
  service: DrillService | null;
  /** 当前下钻层级（保留以备 L2/L3/L4 接入）。 */
  level: DrillLevel;
  /** 切换下钻层级（L2/L3/L4 启用后接入）。 */
  onChangeLevel: (level: DrillLevel) => void;
  /** 关闭 Drawer（清空 service，回到 L0）。 */
  onClose: () => void;
}

const STAGE_TOTAL = 7;

export function ServiceDrillDrawer({
  service,
  level,
  onChangeLevel,
  onClose,
}: ServiceDrillDrawerProps) {
  if (!service) return null;

  const hasChainStage = service.chain_stage !== null;
  const stageText = hasChainStage
    ? `${service.chain_stage} / ${STAGE_TOTAL}（${service.chain_stage_label}${
        service.in_chain_concept ? `，${service.in_chain_concept}核心` : ''
      }）`
    : `${service.chain_stage_label}`;

  return (
    <aside
      className="fixed top-0 right-0 h-full w-[480px] max-w-[90vw] bg-white shadow-2xl border-l border-slate-200 z-50 flex flex-col"
      role="complementary"
      aria-label={`${service.name_zh} 下钻 Drawer`}
      data-service-id={service.id}
    >
      {/* 顶部：服务名 + 关闭 */}
      <header className="flex items-start justify-between px-6 py-5 border-b border-slate-200 shrink-0">
        <div className="min-w-0 pr-4">
          <h2 className="text-lg font-semibold text-slate-800 leading-tight truncate">
            {service.name_zh}
          </h2>
          <p className="text-svc-en text-slate-500 mt-0.5">{service.name_en}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-700 text-xl leading-none shrink-0"
          aria-label="关闭 Drawer"
        >
          ✕
        </button>
      </header>

      {/* 主体：L1 业务视图（默认） */}
      <div className="flex-1 overflow-y-auto">
        <section
          className="bg-canvas px-6 py-5"
          aria-label="L1 业务"
          data-level="1"
        >
          <div className="flex items-center gap-2 mb-3">
            <span className="inline-block h-2 w-2 rounded-full bg-slate-700" />
            <span className="text-sm font-semibold text-slate-700">
              L1 业务
            </span>
            <span className="text-svc-meta text-slate-400 ml-1">
              · 默认显示
            </span>
          </div>

          <div className="space-y-3 text-[15px] leading-relaxed text-slate-700">
            {/* 📍 所属链路阶段 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                📍
              </span>
              <span className="font-medium text-slate-800">
                所属链路阶段：
              </span>
              <span className="text-slate-700">{stageText}</span>
            </div>

            {/* 🏷️ 所属业务域 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                🏷️
              </span>
              <span className="font-medium text-slate-800">所属业务域：</span>
              <span className="text-slate-700">{service.domain_label}</span>
            </div>

            {/* 🎯 中台角色 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                🎯
              </span>
              <span className="font-medium text-slate-800">中台角色：</span>
              <span className="text-slate-700">
                {service.role_in_midplatform}
              </span>
            </div>

            {/* ✨ 接入它能省什么 */}
            <div>
              <div>
                <span aria-hidden="true" className="mr-1.5">
                  ✨
                </span>
                <span className="font-medium text-slate-800">
                  接入它能省什么：
                </span>
              </div>
              {service.access_value && service.access_value.length > 0 ? (
                <ul className="mt-2 ml-6 space-y-1 list-disc text-slate-700">
                  {service.access_value.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 ml-6 text-slate-400 text-sm">
                  （暂无整理的接入价值点）
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 底部：L2 / L3 / L4 入口按钮（占位，下一 task 接） */}
        <section
          className="px-6 py-5 border-t border-slate-200"
          aria-label="下钻入口"
        >
          <div className="rounded-node border border-slate-200 bg-white p-3 flex flex-col gap-2">
            <DrillEntryButton
              level={2}
              title="看它在数据流里怎么连"
              subtitle="L2 关系 · 上下游依赖"
              active={level === 2}
              onClick={() => onChangeLevel(2)}
            />
            <DrillEntryButton
              level={3}
              title="看技术细节"
              subtitle="L3 技术 · 栈 / 时序 / 端口"
              active={level === 3}
              onClick={() => onChangeLevel(3)}
            />
            <DrillEntryButton
              level={4}
              title="看原始设计文档"
              subtitle="L4 文档 · docs/{service}.md"
              active={level === 4}
              onClick={() => onChangeLevel(4)}
            />
          </div>
          <p className="text-svc-meta text-slate-400 mt-3 text-center">
            L2 / L3 / L4 展开中，下一波任务接入
          </p>
        </section>
      </div>
    </aside>
  );
}

interface DrillEntryButtonProps {
  level: DrillLevel;
  title: string;
  subtitle: string;
  active: boolean;
  onClick: () => void;
}

function DrillEntryButton({
  level,
  title,
  subtitle,
  active,
  onClick,
}: DrillEntryButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled
      title={`L${level} 入口（下一任务接入）`}
      className={`flex flex-col items-start text-left px-3 py-2 rounded border transition-colors cursor-not-allowed ${
        active
          ? 'border-slate-700 bg-slate-50'
          : 'border-slate-200 bg-white'
      } opacity-70`}
      aria-label={`${title}（占位）`}
    >
      <span className="text-sm font-medium text-slate-700">{title}</span>
      <span className="text-svc-meta text-slate-400 mt-0.5">{subtitle}</span>
    </button>
  );
}

export default ServiceDrillDrawer;
