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
 * 服务卡片字号：中文名 16 / 英文名 12 / 阶段 10 / 业务域 10
 *
 * 注：完整 `ServiceCard` 由 task_003_15 提供；此处内联一个简化版
 *     (`ServiceCardInline`) 仅承担本切面所需的展示职责。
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

interface Service {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  domain: string;
  domain_label: string;
  in_chain_concept: string | null;
}

const serviceList = services as Service[];
const serviceById = new Map(serviceList.map((s) => [s.id, s]));

/** 业务域 → 边框色（与 tailwind.config.js 的 domain.* 对应） */
const domainBorderClass: Record<string, string> = {
  infrastructure: 'border-domain-infra',
  'data-asset': 'border-domain-data-asset',
  'data-collection': 'border-domain-data-collect',
  'business-app': 'border-domain-biz-app',
  platform: 'border-domain-platform',
};

// ─────────────────────────────────────────────────────────────────
// 服务卡片（内联简化版；task_003_15 后切到独立 <ServiceCard/>）
// ─────────────────────────────────────────────────────────────────

function ServiceCardInline({
  service,
  isGold,
  onSelect,
}: {
  service: Service;
  isGold: boolean;
  onSelect: (id: string) => void;
}) {
  const containerCls = isGold
    ? 'border-[1.5px] border-concept-gold bg-concept-gold-soft'
    : `border-[1.5px] ${domainBorderClass[service.domain] ?? 'border-slate-300'} bg-white`;

  return (
    <div
      className={`rounded-node ${containerCls} shadow-node px-3 py-2.5 w-full cursor-pointer hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-slate-400`}
      data-service-id={service.id}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(service.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(service.id);
        }
      }}
      aria-label={`查看 ${service.name_zh} 详情`}
    >
      <div
        className={`text-svc-zh leading-tight ${
          isGold ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'
        }`}
      >
        {service.name_zh}
      </div>
      <div className="text-svc-en text-slate-500 leading-tight mt-0.5">
        {service.name_en}
      </div>
      <div className="text-svc-meta text-slate-500 leading-tight mt-1.5">
        阶段{service.chain_stage ?? '—'} {service.chain_stage_label}
        {isGold && (
          <span className="text-concept-gold font-medium ml-1">★ 金框</span>
        )}
      </div>
      <div className="text-svc-meta text-slate-400 leading-tight mt-0.5">
        · {service.domain_label}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 外部数据源卡片（阶段 1）
// ─────────────────────────────────────────────────────────────────

function ExternalSourceCard({ sources }: { sources: string[] }) {
  return (
    <div className="rounded-node border border-dashed border-slate-300 bg-slate-100 shadow-node px-3 py-2.5 w-full">
      <div className="text-svc-zh font-medium text-slate-600 leading-tight">
        外部数据源
      </div>
      <div className="text-svc-en text-slate-400 leading-tight mt-0.5">
        External Platforms
      </div>
      <div className="text-svc-meta text-slate-500 leading-tight mt-1.5 space-y-0.5">
        {sources.map((src) => (
          <div key={src}>· {EXTERNAL_SOURCE_LABELS[src] ?? src}</div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 客户终端方块（阶段 7 附加方块）
// 外层：浅灰底虚线框"出口外"，明示"数据离开中台触达客户终端"
// 内层：CustomerTerminalCard — App / Web / 第三方
// 阶段 7 视觉（DESIGN.md §3.1 / §3.2）：
//   - 上方阶段名"客户"由 StageColumn 顶部统一渲染
//   - 中间是 API 网关服务卡（ServiceCardInline，infrastructure 深灰边）
//   - 下方一条粗箭头（→）从 API 网关指向本方块
//   - 本方块外再套一层虚线浅灰框，表示"出口外"（已离开中台）
// ─────────────────────────────────────────────────────────────────

function CustomerExitArrow() {
  return (
    <div
      className="flex items-center justify-center w-full py-1"
      aria-hidden="true"
      data-role="customer-exit-arrow"
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 22 22"
        fill="none"
        className="shrink-0"
      >
        <path
          d="M11 2 L11 17 M4 11 L11 18 L18 11"
          stroke="#475569"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function CustomerTerminalCard() {
  return (
    <div className="rounded-node border border-slate-400 bg-slate-200 shadow-node px-3 py-2.5 w-full">
      <div className="text-svc-zh font-semibold text-slate-700 leading-tight">
        客户终端
      </div>
      <div className="text-svc-en text-slate-500 leading-tight mt-0.5">
        Customer
      </div>
      <div className="text-svc-meta text-slate-600 leading-tight mt-1.5">
        App · Web · 第三方
      </div>
    </div>
  );
}

/** 阶段 7 客户终点区：粗箭头 + 虚线浅灰"出口外"框 + CustomerTerminalCard */
function CustomerTerminalBlock() {
  return (
    <div
      className="rounded-node border-[1.5px] border-dashed border-slate-300 bg-slate-50/60 px-2.5 py-2 w-full"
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
      <div
        className="flex items-center gap-1 rounded-full border-[1.5px] px-2.5 py-1 shadow-node transition-colors"
        style={{
          borderColor: GOLD_CONCEPT_COLORS.gold,
          backgroundColor: GOLD_CONCEPT_COLORS.softBg,
        }}
      >
        <span
          className="text-[11px] font-semibold tracking-wide whitespace-nowrap"
          style={{ color: GOLD_CONCEPT_COLORS.gold }}
        >
          {GOLD_CONCEPT_COLORS.connectorLabel}
        </span>
        <svg
          width="22"
          height="12"
          viewBox="0 0 22 12"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M1 6 H17 M12 1 L18 6 L12 11"
            stroke={GOLD_CONCEPT_COLORS.gold}
            strokeWidth="1.8"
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
  onSelect,
}: {
  stage: ChainStage;
  isGold: boolean;
  onSelect: (id: string) => void;
}) {
  const stageNumCls = isGold
    ? 'text-concept-gold'
    : stage.isExternal
    ? 'text-slate-400'
    : 'text-slate-500';

  const labelCls = isGold
    ? 'text-slate-900 font-semibold'
    : 'text-slate-700 font-medium';

  const dataStateCls = isGold
    ? 'text-concept-gold font-medium'
    : stage.isExternal
    ? 'text-slate-400'
    : 'text-slate-600';

  return (
    <div
      className="flex flex-col items-stretch min-w-[140px] flex-1"
      data-stage={stage.stage}
    >
      {/* 顶部：阶段编号 + 阶段名 */}
      <div className="text-center pb-3">
        <div className={`text-xs font-mono ${stageNumCls}`}>[{stage.stage}]</div>
        <div className={`text-sm mt-0.5 ${labelCls}`}>{stage.label}</div>
      </div>

      {/* 中部：承载方块（外部数据源 / 服务卡片们 / 客户终端） */}
      <div className="flex-1">
        {stage.isExternal && stage.externalSources ? (
          <ExternalSourceCard sources={stage.externalSources} />
        ) : (
          <div className="flex flex-col gap-2">
            {stage.services.map((id) => {
              const svc = serviceById.get(id);
              if (!svc) return null;
              return (
                <ServiceCardInline
                  key={id}
                  service={svc}
                  isGold={isGold}
                  onSelect={onSelect}
                />
              );
            })}
            {stage.isCustomer && <CustomerTerminalBlock />}
          </div>
        )}
      </div>

      {/* 底部：数据形态 */}
      <div className="text-center pt-3 mt-1 border-t border-dashed border-slate-200">
        <div className="text-svc-meta text-slate-400 leading-tight">数据形态</div>
        <div className={`text-svc-en leading-tight mt-0.5 ${dataStateCls}`}>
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

  return (
    <section className="w-full" aria-label="数据流转 7 段链路">
      {/* 顶部 Banner（DESIGN.md §3.3） */}
      <div className="mb-6 rounded-node bg-white border border-slate-200 px-5 py-4 shadow-node">
        <div className="text-base font-semibold text-slate-800">
          整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。
        </div>
        <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
          原始 → 采集 → 调度 → 标准化 → 标签化 → 业务应用 → 客户，
          每走一步就多一份价值。
          <span className="text-concept-gold font-medium">
            「舆情判断」= 阶段 5（标签化）+ 阶段 6（业务应用）两个金框环节
          </span>
          ，CEO 一眼可见。
        </p>
      </div>

      {/* 7 段横排 */}
      <div className="flex flex-row items-stretch gap-2 overflow-x-auto pb-4">
        {CHAIN.map((stage, idx) => (
          <Fragment key={stage.stage}>
            <StageColumn
              stage={stage}
              isGold={stageGoldMap.get(stage.stage) ?? false}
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
