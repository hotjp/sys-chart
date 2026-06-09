/**
 * DataFlowChain — 切面 1「数据流转」7 段链路视图
 *
 * 与 DESIGN.md §3.1 / §3.2 / §11.2 / §12.3 一致：
 *   - 横排 7 列，每列顶部为阶段编号 [1]~[7] + 阶段名
 *   - 中部为承载服务卡片（或外部数据源卡片 / 客户终端方块）
 *   - 底部为该阶段数据形态
 *   - 阶段 1 灰底虚线（外部，非中台服务）
 *   - 阶段 5 + 6 双金框（"舆情判断"业务概念，金 #D4AF37 / 浅金 #FEF3C7）
 *     —— 由 services.json 的 `in_chain_concept === '舆情判断'` 字段驱动
 *   - 阶段 5 与 阶段 6 之间用「舆情判断 ★ 业务概念」金色连线标注
 *   - 阶段 7 客户终点 = API 网关（出口通道）+ 粗箭头 + 客户终端方块
 *     客户终端方块外套浅灰虚线框表示"出口外"（已离开中台）
 *   - 段间以 SVG 箭头连接
 *
 * 跨切面高亮（task_006_02 / DESIGN.md §9.1）：
 *   - URL 中的 `?service=<id>` 通过 useHighlightedService 读取
 *   - 该 id 对应的 ServiceCard 渲染时 isHighlighted=true → 外环金边
 *   - 与 in_chain_concept 的"金框业务概念"叠加时仍可辨识
 *
 * 服务卡片字号：中文名 16 / 英文名 12 / 阶段 10 / 业务域 10
 * （节点统一格式见 ./ServiceCard，遵循 DESIGN.md §12.3）
 */

import { Fragment } from 'react';
import services from '../data/services.json';
import {
  CHAIN,
  EXTERNAL_SOURCE_LABELS,
  GOLD_CONCEPT_COLORS,
  GOLD_CONCEPT_NAME,
  isGoldStage,
  type ChainStage,
} from '../data/chain';
import { ServiceCard } from './ServiceCard';
import { buildTooltip, type ServiceWithRole } from '../utils/tooltip';
import { useHighlightedService } from '../hooks/useHighlightedService';

const serviceList = services as ServiceWithRole[];
const serviceById = new Map(serviceList.map((s) => [s.id, s]));

// ─────────────────────────────────────────────────────────────────
// 外部数据源卡片（阶段 1）
// h-full 撑满列高，与服务卡片高度对齐（B1）
// ─────────────────────────────────────────────────────────────────

function ExternalSourceCard({ sources }: { sources: string[] }) {
  return (
    <div className="rounded-node border border-dashed border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 shadow-node px-3 py-2.5 w-full h-full flex flex-col">
      <div className="text-svc-zh font-medium text-slate-600 dark:text-slate-200 leading-tight">
        外部数据源
      </div>
      <div className="text-svc-en text-slate-400 dark:text-slate-400 leading-tight mt-0.5">
        External Platforms
      </div>
      <div className="text-svc-meta text-slate-500 dark:text-slate-400 leading-snug mt-1.5 space-y-0.5">
        {sources.map((src) => (
          <div key={src}>· {EXTERNAL_SOURCE_LABELS[src] ?? src}</div>
        ))}
      </div>
      {/* 与服务卡片 4 行结构对齐：B1 高度统一 */}
      <div className="text-svc-meta text-slate-500 dark:text-slate-400 leading-tight mt-auto pt-2">
        阶段 1 原始
      </div>
      <div className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
        · 外部数据
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 客户终端方块（阶段 7 附加方块）
// 外层：浅灰底虚线框"出口外"，明示"数据离开中台触达客户终端"
// 内层：CustomerTerminalCard — App / Web / 第三方
// 阶段 7 视觉（DESIGN.md §3.1 / §3.2）：
//   - 上方阶段名"出口"由 StageColumn 顶部统一渲染
//   - 中间是 API 网关服务卡（ServiceCard，infrastructure 深灰边）
//   - 下方一条细箭头 + "离开中台"注释指向本方块（C2/C3 修复）
//   - 本方块外再套一层虚线浅灰框，整体向右下偏移表达"出口外"（D1）
// ─────────────────────────────────────────────────────────────────

function CustomerExitArrow() {
  return (
    <div
      className="flex flex-col items-center justify-center w-full py-0.5"
      aria-hidden="true"
      data-role="customer-exit-arrow"
    >
      <span className="text-[9px] tracking-wider text-slate-400 dark:text-slate-500 mb-0.5">
        离开中台
      </span>
      <svg
        width="22"
        height="12"
        viewBox="0 0 22 12"
        fill="none"
        className="shrink-0"
      >
        <path
          d="M1 6 H17 M12 1 L18 6 L12 11"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function CustomerTerminalCard() {
  return (
    <div className="rounded-node border border-slate-400 dark:border-slate-500 bg-slate-200 dark:bg-slate-700 shadow-node px-3 py-2.5 w-full">
      <div className="text-svc-zh font-semibold text-slate-700 dark:text-slate-100 leading-tight">
        客户终端
      </div>
      <div className="text-svc-en text-slate-500 dark:text-slate-300 leading-tight mt-0.5">
        Customer
      </div>
      <div className="text-svc-meta text-slate-600 dark:text-slate-400 leading-tight mt-1.5">
        App · Web · 第三方
      </div>
    </div>
  );
}

/** 阶段 7 客户终点区：细箭头 + 虚线浅灰"出口外"框 + CustomerTerminalCard
 *  与上方 API 网关卡片左右对齐（D1 撤销偏移："出口外"语义靠虚线边框 + "离开中台"注释表达） */
function CustomerTerminalBlock() {
  return (
    <div
      className="rounded-node border-[1.5px] border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/40 dark:bg-slate-900/30 px-2.5 py-2 w-full"
      data-role="customer-exit-frame"
      aria-label="客户终点 出口外"
    >
      <CustomerExitArrow />
      <CustomerTerminalCard />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 段间箭头
// ─────────────────────────────────────────────────────────────────

function StageArrow() {
  return (
    <div
      className="flex items-center justify-center px-0.5 self-center shrink-0"
      aria-hidden="true"
    >
      <svg width="26" height="14" viewBox="0 0 26 14" fill="none">
        <path
          d="M1 7 H20 M15 2 L21 7 L15 12"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 金框业务概念连线（阶段 5+6 之间）
// 用浅金底 + 金色描边 + 加粗箭头替代普通灰箭头，
// 中央标注 "舆情判断 ★ 业务概念" 文字。鼠标悬停时强化金色描边。
// ─────────────────────────────────────────────────────────────────

function GoldConceptConnector() {
  return (
    <div
      className="flex items-center justify-center self-center shrink-0 group"
      data-gold-concept={GOLD_CONCEPT_NAME}
      aria-label={`${GOLD_CONCEPT_NAME} 业务概念连线`}
    >
      {/* C1 修复：减小 pill 高度（py-1→py-0.5、字号 11→10），与普通箭头视觉重心对齐 */}
      <div
        className="flex items-center gap-1 rounded-full border bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 shadow-sm transition-colors"
        style={{
          borderColor: GOLD_CONCEPT_COLORS.gold,
        }}
      >
        <span
          className="text-[10px] font-semibold tracking-wide whitespace-nowrap"
          style={{ color: GOLD_CONCEPT_COLORS.gold }}
        >
          {GOLD_CONCEPT_COLORS.connectorLabel}
        </span>
        <svg
          width="20"
          height="10"
          viewBox="0 0 20 10"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M1 5 H15 M11 1 L16 5 L11 9"
            stroke={GOLD_CONCEPT_COLORS.gold}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 单列（一个阶段）
// ─────────────────────────────────────────────────────────────────

function StageColumn({
  stage,
  isGold,
  highlightedId,
  onSelect,
}: {
  stage: ChainStage;
  isGold: boolean;
  highlightedId: string | null;
  onSelect: (id: string) => void;
}) {
  // A2 修复：外部阶段编号 slate-400 → slate-500（避免与金框色块混在一起看不清）
  const stageNumCls = isGold
    ? 'text-concept-gold'
    : stage.isExternal
    ? 'text-slate-500'
    : 'text-slate-500';

  const labelCls = isGold
    ? 'text-slate-900 font-semibold'
    : 'text-slate-700 font-medium';

  // E2 修复：金框阶段底部"数据形态"改用普通灰色，避免与卡片金边形成二次强调
  const dataStateCls =
    stage.isExternal
      ? 'text-slate-500'
      : 'text-slate-700 font-medium';

  return (
    <div
      className="flex flex-col items-stretch min-w-[140px] flex-1"
      data-stage={stage.stage}
    >
      {/* A1 修复：阶段编号 [N] + 阶段名 同行排（items-baseline 保持基线对齐） */}
      <div className="flex items-baseline justify-center gap-1.5 pb-3">
        <span className={`text-xs font-mono ${stageNumCls}`}>[{stage.stage}]</span>
        <span className={`text-sm ${labelCls}`}>{stage.label}</span>
      </div>

      {/* 中部：承载方块（外部数据源 / 服务卡片们 / 客户终端） */}
      <div className="flex-1">
        {stage.isExternal && stage.externalSources ? (
          <ExternalSourceCard sources={stage.externalSources} />
        ) : (
          <div className="flex flex-col gap-2 h-full">
            {stage.services.map((id) => {
              const svc = serviceById.get(id);
              if (!svc) return null;
              return (
                <ServiceCard
                  key={id}
                  service={svc}
                  isGold={isGold}
                  isHighlighted={highlightedId === id}
                  title={buildTooltip(svc, CHAIN, serviceList)}
                  onClick={onSelect}
                />
              );
            })}
            {stage.isCustomer && <CustomerTerminalBlock />}
          </div>
        )}
      </div>

      {/* E1 修复：底部"数据形态"主次分明 —— 标签小灰、值中等权重 */}
      <div className="text-center pt-3 mt-2 border-t border-dashed border-slate-200/80 dark:border-slate-700/60">
        <div className="text-[9px] uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 leading-tight">
          数据形态
        </div>
        <div className={`text-xs leading-tight mt-1 ${dataStateCls}`}>
          {stage.dataState}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 主组件
// ─────────────────────────────────────────────────────────────────

export function DataFlowChain({
  onSelectService,
}: {
  onSelectService: (id: string) => void;
}) {
  // 由 services.json 的 in_chain_concept === '舆情判断' 驱动每段是否金框
  const stageGoldMap = new Map<number, boolean>(
    CHAIN.map((stage) => [stage.stage, isGoldStage(stage, serviceList)]),
  );

  // 跨切面高亮：URL ?service=<id> → 当前应被金边高亮的服务 id（task_006_02）
  const { highlightedId } = useHighlightedService();

  return (
    <section className="w-full mt-6" aria-label="数据流转 7 段链路">
      {/* 顶部 Banner 由父级 App.tsx 统一渲染（避免重复） */}

      {/* 7 段横排 */}
      <div className="flex flex-row items-stretch gap-2 overflow-x-auto pb-4">
        {CHAIN.map((stage, idx) => (
          <Fragment key={stage.stage}>
            <StageColumn
              stage={stage}
              isGold={stageGoldMap.get(stage.stage) ?? false}
              highlightedId={highlightedId}
              onSelect={onSelectService}
            />
            {idx < CHAIN.length - 1 && (
              // 阶段 5 → 6 之间换成金色业务概念连线
              stage.stage === 5 && stageGoldMap.get(6) ? (
                <GoldConceptConnector />
              ) : (
                <StageArrow />
              )
            )}
          </Fragment>
        ))}
      </div>
    </section>
  );
}

export default DataFlowChain;
