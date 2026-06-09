/**
 * ServiceDrillDrawer — 服务节点 5 级下钻 Drawer
 *
 * 与 DESIGN.md §4.3 / §4.4 / §12.2 一致：
 *   - 右侧滑出（fixed right-0 top-0 h-full w-[480px]）
 *   - 顶部：服务中文名 + 英文名 + 关闭按钮（X）
 *   - L1 区块（浅色 bg-[#F8FAFC]，默认显示）：
 *       📍 所属链路阶段：{chain_stage} / 7（{chain_stage_label}）
 *       🏷️ 所属业务域：{domain_label}
 *       🎯 中台角色：{role_in_midplatform}
 *       ✨ 接入它能省什么：{access_value.map 渲染 bullet}
 *   - L3 区块（深色 bg-slate-900 text-slate-100，等宽字体 font-mono，13~14px）：
 *       技术栈：techStack 按 类别 + 值 渲染列表
 *       关键流程：keyFlows 数组的 steps 渲染有序列表
 *       端口：HTTP / Metrics / Pprof 三个数字，等宽字体
 *       底部"收起 L3"按钮折叠回 L1
 *   - L4 区块（点击触发：window.open 打开 docs/<file>.md 原始文档，新 Tab）
 *       无 sourceDoc 时按钮置灰 + hover 提示"暂无原始文档"
 *
 * 渐进披露 level 语义：
 *   level >= 3 → L3 展开
 *   （L2 关系视图已删除：上下游关系直接看主图切面 1，无需在 480px 抽屉里重画）
 *
 * 本任务（task_003_14）补下钻层级色阶与圆点视觉（DESIGN.md §4.5）：
 *   - L1 浅色区块  bg-canvas       (#F8FAFC)
 *   - L3 深色区块  bg-slate-900    (#1E293B) + text-slate-100
 *   - L1/L3 区块头 + 入口按钮：DrillLevelDot 渲染圆点
 *       currentLevel >= level → 实心圆（当前层级）
 *       currentLevel <  level → 空心圆（未展开）
 *   - L4 入口按钮不显示圆点（无 level 状态，触发新 Tab 跳文档）
 */

import { lazy, Suspense, useState } from 'react';
import type { DrillLevel, FacetKey } from '../hooks/useServiceState';

// MarkdownViewer 按需加载：marked (~30KB) 与本组件仅在用户首次点 L4 时下载
// 不影响首屏与 chain/roles/domain/arch 切面切换的体积预算
const MarkdownViewer = lazy(() =>
  import('./MarkdownViewer').then((m) => ({ default: m.MarkdownViewer })),
);
import { ChainBreadcrumb } from './ChainBreadcrumb';
import {
  getCrossFacetLinks,
  type CrossFacetLink,
} from '../utils/crossFacet';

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
  /** 当前负责人（可选；缺失时不显示该行） */
  owner?: string;
  // L3 技术视图字段（来自 services.json，可选；DESIGN.md §10.1）
  techStack?: TechStackItem[];
  keyFlows?: KeyFlow[];
  ports?: ServicePorts;
}

/** 技术栈条目（来自 src/parser/types.ts TechItem） */
export interface TechStackItem {
  category: string;
  value: string;
  raw?: string;
}

/** 关键流程（DESIGN.md §10.1 key_flows） */
export interface KeyFlow {
  name: string;
  steps: string[];
}

/** 端口（DESIGN.md §10.1 ports） */
export interface ServicePorts {
  http?: number;
  metrics?: number;
  pprof?: number;
}

interface ServiceDrillDrawerProps {
  /** 当前选中的服务；null 时 Drawer 隐藏。 */
  service: DrillService | null;
  /** 当前下钻层级（保留以备 L2/L3/L4 接入）。 */
  level: DrillLevel;
  /** 当前切面（用于面包屑第一段展示）。 */
  facet: FacetKey;
  /** 切换下钻层级（L2/L3/L4 启用后接入）。 */
  onChangeLevel: (level: DrillLevel) => void;
  /** 关闭 Drawer（清空 service，回到 L0）。 */
  onClose: () => void;
  /**
   * 切换切面（跨切面穿越链接点击时调用；task_006_01 落地）。
   * 可选：未传时"在别的视图里看它"区块隐藏，保持向后兼容。
   * 调用方在 useServiceState 内部只换 facet 字段、保留 service + level。
   */
  onChangeFacet?: (facet: FacetKey) => void;
}

const STAGE_TOTAL = 7;

/**
 * 服务 id → 原始文档文件名映射（L4 跳转用）。
 *
 * 来源：src/raw-docs/ 实际文件名（与 docs/*.md 一致）。
 * 约束：services.json 暂未落 sourceDoc 字段（任务边界外），故在此处一次性映射。
 * 约定：与 service.id 一致的部分用小写连字符；只有 api-gateway 走全大写历史名，
 *       public-opinion-scheduler 把连字符替换为下划线。
 */
const SERVICE_SOURCE_DOC: Record<string, string> = {
  'api-gateway': 'GATEWAY_BEST_PRACTICES.md',
  'auth-center': 'auth-center.md',
  'crawler-platform': 'crawler-platform.md',
  'data-service': 'data-service.md',
  'opinion-service': 'opinion-service.md',
  'phone-control': 'phone-control.md',
  'public-opinion-scheduler': 'public_opinion_scheduler.md',
  'tag-sense': 'tag-sense.md',
};

/** 解析服务对应的原始文档文件名；无对应文档返回 null（按钮置灰 + hover 提示）。 */
function getServiceSourceDoc(serviceId: string): string | null {
  return SERVICE_SOURCE_DOC[serviceId] ?? null;
}

export function ServiceDrillDrawer({
  service,
  level,
  facet,
  onChangeLevel,
  onClose,
  onChangeFacet,
}: ServiceDrillDrawerProps) {
  if (!service) return null;

  const hasChainStage = service.chain_stage !== null;
  const stageText = hasChainStage
    ? `${service.chain_stage} / ${STAGE_TOTAL}（${service.chain_stage_label}${
        service.in_chain_concept ? `，${service.in_chain_concept}核心` : ''
      }）`
    : `${service.chain_stage_label}`;

  // 面包屑用：阶段段文本（chain_stage 阶段化前缀）；非链路服务走 chain_stage_label 兜底
  const breadcrumbStageLabel = hasChainStage
    ? `阶段${service.chain_stage} ${service.chain_stage_label}`
    : service.chain_stage_label;

  // L2 关系视图已删除：上下游关系直接看主图切面 1，不在 480px 抽屉里重画

  // 渐进披露：level >= 3 → L3 展开
  const l3Expanded = level >= 3;

  // L3 入口按钮：展开时回退到 L1，未展开时跳到 L3
  const toggleL3 = () => {
    onChangeLevel(l3Expanded ? 1 : 3);
  };

  // L3 技术视图数据可用性（DESIGN.md §10.1）
  const techStack = service.techStack ?? [];
  const keyFlows = service.keyFlows ?? [];
  const ports = service.ports;
  const hasTechStack = techStack.length > 0;
  const hasKeyFlows = keyFlows.length > 0;
  const hasPorts = !!ports && (ports.http != null || ports.metrics != null || ports.pprof != null);
  const hasAnyL3 = hasTechStack || hasKeyFlows || hasPorts;

  // L4 文档：解析 service.id → 原始文档文件名（DESIGN.md §4.3 / §4.4）
  // - 有 sourceDoc：按钮可点，点击 → 打开内嵌 MarkdownViewer 模态
  // - 无 sourceDoc：按钮置灰，hover 提示"暂无原始文档"
  const l4SourceDoc = getServiceSourceDoc(service.id);
  const l4Disabled = !l4SourceDoc;
  const l4Tooltip = l4SourceDoc
    ? `在弹窗里查看 docs/${l4SourceDoc} 原始文档`
    : '暂无原始文档';
  const l4Subtitle = l4SourceDoc
    ? `L4 文档 · ${l4SourceDoc}`
    : 'L4 文档 · 暂无原始文档';

  // L4 模态：lazy 加载 MarkdownViewer；首次点击时拉取 chunk
  const [l4Open, setL4Open] = useState(false);
  const handleOpenL4 = () => {
    if (!l4SourceDoc) return;
    setL4Open(true);
  };
  const handleCloseL4 = () => setL4Open(false);

  // 跨切面穿越链接（DESIGN.md §9.1）：列出 5 切面对当前 service 的可用性
  // - 当前 facet 高亮（金色），不可点
  // - available=true：可点，点击 → onChangeFacet(key)（useServiceState 自动保留 service+level）
  // - available=false：置灰 + hover 提示"未涉及"
  const crossFacetLinks: CrossFacetLink[] = getCrossFacetLinks(service);
  const showCrossFacet = !!onChangeFacet;

  return (
    <aside
      className="fixed top-0 right-0 h-full w-[480px] max-w-[90vw] bg-white dark:bg-slate-800 shadow-2xl border-l border-slate-200 dark:border-slate-700 z-50 flex flex-col"
      role="complementary"
      aria-label={`${service.name_zh} 下钻 Drawer`}
      data-service-id={service.id}
    >
      {/* 顶部面包屑：切面 / 阶段 / 服务 / 层级（DESIGN.md §4.4 + §9.1） */}
      <ChainBreadcrumb
        facet={facet}
        stageLabel={breadcrumbStageLabel}
        serviceName={service.name_zh}
        level={level}
        onClose={onClose}
      />

      {/* 顶部：服务名 + 关闭 */}
      <header className="flex items-start justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-700 shrink-0">
        <div className="min-w-0 pr-4">
          <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 leading-tight truncate">
            {service.name_zh}
          </h2>
          <p className="text-svc-en text-slate-500 dark:text-slate-400 mt-0.5">{service.name_en}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 text-xl leading-none shrink-0"
          aria-label="关闭 Drawer"
        >
          ✕
        </button>
      </header>

      {/* 跨切面穿越链接（DESIGN.md §9.1）：Drawer 顶部"在别的视图里看它" */}
      {showCrossFacet && (
        <section
          className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-canvas dark:bg-slate-900/40 shrink-0"
          aria-label="跨切面穿越"
          data-section="cross-facet"
        >
          <div className="flex items-center gap-2 mb-2.5">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full bg-concept-gold shrink-0"
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tracking-wide">
              在别的视图里看它
            </span>
            <span className="text-svc-meta text-slate-400 dark:text-slate-500 ml-1">
              · 5 切面
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {crossFacetLinks.map((link) => (
              <CrossFacetChip
                key={link.facet}
                link={link}
                isCurrent={link.facet === facet}
                serviceName={service.name_zh}
                onSelect={onChangeFacet}
              />
            ))}
          </div>
        </section>
      )}

      {/* 主体：L1 业务视图（默认）+ L3 技术视图（展开） */}
      <div className="flex-1 overflow-y-auto">
        {/* L1 区块：浅色背景 */}
        <section
          className="bg-canvas dark:bg-slate-900/40 px-6 py-5"
          aria-label="L1 业务"
          data-level="1"
        >
          <div className="flex items-center gap-2 mb-3">
            {/* L1 始终为当前层级 → 实心圆点（DESIGN.md §4.5） */}
            <DrillLevelDot level={1} currentLevel={Math.max(1, level)} tone="dark" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              L1 业务
            </span>
            <span className="text-svc-meta text-slate-400 dark:text-slate-500 ml-1">
              · 默认显示
            </span>
          </div>

          <div className="space-y-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
            {/* 📍 所属链路阶段 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                📍
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-100">
                所属链路阶段：
              </span>
              <span className="text-slate-700 dark:text-slate-200">{stageText}</span>
            </div>

            {/* 🏷️ 所属业务域 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                🏷️
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-100">所属业务域：</span>
              <span className="text-slate-700 dark:text-slate-200">{service.domain_label}</span>
            </div>

            {/* 👤 当前负责人（可选字段；缺失则整行不渲染） */}
            {service.owner && (
              <div>
                <span aria-hidden="true" className="mr-1.5">
                  👤
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  当前负责人：
                </span>
                <span className="text-slate-700 dark:text-slate-200">{service.owner}</span>
              </div>
            )}

            {/* 🎯 中台角色 */}
            <div>
              <span aria-hidden="true" className="mr-1.5">
                🎯
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-100">中台角色：</span>
              <span className="text-slate-700 dark:text-slate-200">
                {service.role_in_midplatform}
              </span>
            </div>

            {/* ✨ 接入它能省什么 */}
            <div>
              <div>
                <span aria-hidden="true" className="mr-1.5">
                  ✨
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  接入它能省什么：
                </span>
              </div>
              {service.access_value && service.access_value.length > 0 ? (
                <ul className="mt-2 ml-6 space-y-1 list-disc text-slate-700 dark:text-slate-200">
                  {service.access_value.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 ml-6 text-slate-400 dark:text-slate-500 text-sm">
                  （暂无整理的接入价值点）
                </p>
              )}
            </div>
          </div>
        </section>

        {/* L3 技术区块：深色背景 + 等宽字体（仅展开时渲染） */}
        {l3Expanded && (
          <section
            id="l3-tech"
            className="bg-slate-900 text-slate-100 px-6 py-5 border-t border-slate-700 font-mono text-[13px] leading-relaxed"
            aria-label="L3 技术"
            data-level="3"
          >
            <div className="flex items-center gap-2 mb-3 font-sans">
              {/* L3 深色背景上用 light tone；level >= 3 时实心圆点 */}
              <DrillLevelDot level={3} currentLevel={level} tone="light" />
              <span className="text-sm font-semibold text-slate-100">
                L3 技术
              </span>
              <span className="text-svc-meta text-slate-400 ml-1">
                · 已展开
              </span>
            </div>

            {hasAnyL3 ? (
              <div className="space-y-4" data-testid="l3-tech">
                {/* 技术栈：按 类别 + 值 渲染列表 */}
                {hasTechStack && (
                  <div data-section="tech-stack">
                    <div className="text-slate-300 mb-2 font-semibold">
                      技术栈：
                    </div>
                    <ul className="space-y-1 ml-1">
                      {techStack.map((item, idx) => (
                        <li
                          key={`${item.category}-${idx}`}
                          className="flex items-baseline gap-2"
                        >
                          <span className="text-slate-500 shrink-0">•</span>
                          <span className="text-slate-400 shrink-0">
                            {item.category}
                          </span>
                          <span className="text-slate-500 shrink-0">：</span>
                          <span className="text-slate-100 break-all">
                            {item.value || '-'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 关键流程：keyFlows 数组的 steps 渲染有序列表 */}
                {hasKeyFlows && (
                  <div data-section="key-flows">
                    <div className="text-slate-300 mb-2 font-semibold">
                      关键流程：
                    </div>
                    <div className="space-y-3 ml-1">
                      {keyFlows.map((flow, fIdx) => (
                        <div key={`${flow.name}-${fIdx}`}>
                          <div className="text-slate-200 mb-1">
                            {flow.name}
                          </div>
                          <ol className="list-decimal ml-6 space-y-0.5 text-slate-300 marker:text-slate-500">
                            {flow.steps.map((step, sIdx) => (
                              <li key={sIdx} className="break-words">
                                {step}
                              </li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 端口：HTTP / Metrics / Pprof 三个数字 */}
                {hasPorts && ports && (
                  <div data-section="ports">
                    <div className="text-slate-300 mb-2 font-semibold">
                      端口：
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 ml-1">
                      {ports.http != null && (
                        <span data-port="http">
                          <span className="text-slate-400">HTTP</span>
                          <span className="text-slate-500"> </span>
                          <span className="text-emerald-300">{ports.http}</span>
                        </span>
                      )}
                      {ports.metrics != null && (
                        <span data-port="metrics">
                          <span className="text-slate-400">/ Metrics</span>
                          <span className="text-slate-500"> </span>
                          <span className="text-emerald-300">
                            {ports.metrics}
                          </span>
                        </span>
                      )}
                      {ports.pprof != null && (
                        <span data-port="pprof">
                          <span className="text-slate-400">/ Pprof</span>
                          <span className="text-slate-500"> </span>
                          <span className="text-emerald-300">
                            {ports.pprof}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-400 font-sans text-sm">
                该服务暂未录入技术栈、关键流程或端口信息。
              </p>
            )}

            <div className="mt-5 flex flex-wrap gap-2 font-sans">
              <button
                type="button"
                onClick={toggleL3}
                className="text-sm px-3 py-1.5 rounded border border-slate-500 bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors"
                aria-label="收起 L3"
              >
                ▲ 收起 L3
              </button>
            </div>
          </section>
        )}

        {/* 底部：L3 / L4 入口按钮 */}
        <section
          className="px-6 py-5 border-t border-slate-200 dark:border-slate-700"
          aria-label="下钻入口"
        >
          <div className="rounded-node border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 p-3 flex flex-col gap-2">
            <DrillEntryButton
              level={3}
              currentLevel={level}
              title={l3Expanded ? '收起 L3 技术' : '看技术细节'}
              subtitle="L3 技术 · 栈 / 时序 / 端口"
              active={l3Expanded}
              disabled={false}
              onClick={toggleL3}
            />
            <DrillEntryButton
              level={4}
              currentLevel={level}
              title="看原始设计文档"
              subtitle={l4Subtitle}
              active={false}
              disabled={l4Disabled}
              tooltip={l4Tooltip}
              onClick={handleOpenL4}
            />
          </div>
        </section>
      </div>

      {/* L4 文档模态：按需加载，关闭后再次打开会重新拉取最新源文件 */}
      {l4Open && l4SourceDoc && (
        <Suspense
          fallback={
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 text-white text-sm"
              role="status"
              aria-live="polite"
            >
              正在加载文档渲染器…
            </div>
          }
        >
          <MarkdownViewer
            docFile={l4SourceDoc}
            serviceName={service.name_zh}
            onClose={handleCloseL4}
          />
        </Suspense>
      )}
    </aside>
  );
}

// ─────────────────────────────────────────────────────────────────
// DrillEntryButton — L3 / L4 入口按钮（DESIGN.md §4.5）
// ─────────────────────────────────────────────────────────────────

interface DrillEntryButtonProps {
  level: DrillLevel;
  /** 当前 URL level 状态（用于 DrillLevelDot 的实/空心判定）。 */
  currentLevel: DrillLevel;
  title: string;
  subtitle: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  /** 自定义 hover tooltip；未传则按 disabled 状态用默认提示。 */
  tooltip?: string;
}

function DrillEntryButton({
  level,
  currentLevel,
  title,
  subtitle,
  active,
  disabled,
  onClick,
  tooltip,
}: DrillEntryButtonProps) {
  const baseCls =
    'flex flex-col items-start text-left px-3 py-2 rounded border transition-colors';
  const stateCls = disabled
    ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 opacity-70 cursor-not-allowed'
    : active
    ? 'border-slate-700 bg-slate-50 dark:border-slate-300 dark:bg-slate-700 cursor-pointer'
    : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-500 dark:hover:bg-slate-700 cursor-pointer';

  // 自定义 tooltip 优先；缺省时按 L{n} 入口占位/展开 兜底
  const fallbackTitle = disabled ? `L${level} 入口（不可用）` : `展开 L${level}`;
  const htmlTitle = tooltip ?? fallbackTitle;

  // L4 是文档跳转入口，没有 level 状态，按 DESIGN.md §4.5 不渲染圆点
  const showDot = level <= 3;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={htmlTitle}
      className={`${baseCls} ${stateCls}`}
      aria-label={`${title}${disabled ? '（不可用）' : ''}`}
    >
      <span className="flex items-center gap-2">
        {showDot && (
          <DrillLevelDot level={level} currentLevel={currentLevel} tone="dark" />
        )}
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{title}</span>
      </span>
      <span className="text-svc-meta text-slate-400 dark:text-slate-500 mt-0.5 pl-4">{subtitle}</span>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────
// DrillLevelDot — 下钻层级圆点指示器（DESIGN.md §4.5）
//
// API：level=N, currentLevel=M
//   - currentLevel >= level → 实心圆（当前层级；bg-slate-700 / bg-slate-300）
//   - currentLevel <  level → 空心圆（未展开；border + bg-transparent）
//
// tone:
//   - 'dark'  → 深色圆点（用于 L1/L2 浅色/中色背景；也用于白底入口按钮）
//   - 'light' → 浅色圆点（用于 L3 深色背景）
// ─────────────────────────────────────────────────────────────────

interface DrillLevelDotProps {
  level: number;
  currentLevel: number;
  tone?: 'dark' | 'light';
}

function DrillLevelDot({ level, currentLevel, tone = 'dark' }: DrillLevelDotProps) {
  const isCurrent = currentLevel >= level;
  // 静态 class 拼接：Tailwind JIT 需要完整字面量
  const cls = isCurrent
    ? tone === 'dark'
      ? 'bg-slate-700'
      : 'bg-slate-300'
    : tone === 'dark'
    ? 'bg-transparent border border-slate-700'
    : 'bg-transparent border border-slate-300';
  return (
    <span
      className={`inline-block h-2 w-2 rounded-full shrink-0 ${cls}`}
      data-dot-level={level}
      data-dot-state={isCurrent ? 'current' : 'pending'}
      aria-hidden="true"
    />
  );
}

// ─────────────────────────────────────────────────────────────────
// CrossFacetChip — 跨切面穿越链接按钮（DESIGN.md §9.1）
//
// 三种状态（按视觉优先级）：
//   1) 当前切面：金色高亮（border + text 用 concept-gold），不可点
//   2) 可用：白底 + 描边，hover 变深
//   3) 未涉及：浅灰底 + 描边，opacity 0.5，hover 提示"未涉及"
//
// 点击行为：调用 onSelect(facet) → 父级 setFacet → URL ?facet= 同步
//           useServiceState 内部只换 facet，service + level 保持不变
// ─────────────────────────────────────────────────────────────────

interface CrossFacetChipProps {
  link: CrossFacetLink;
  isCurrent: boolean;
  /** 当前服务名（用于 aria-label）。 */
  serviceName: string;
  onSelect: ((facet: FacetKey) => void) | undefined;
}

function CrossFacetChip({ link, isCurrent, serviceName, onSelect }: CrossFacetChipProps) {
  const label = `在「${link.label}」里看它`;

  // 当前切面：高亮（金色边框 + 浅金底）
  if (isCurrent) {
    return (
      <span
        aria-current="true"
        data-cross-facet={link.facet}
        data-cross-facet-state="current"
        className={[
          'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium',
          'border border-concept-gold bg-amber-50 text-amber-700',
          'dark:bg-amber-900/40 dark:text-amber-200',
          'select-none',
        ].join(' ')}
        title={`当前视图：切面「${link.label}」`}
      >
        <span aria-hidden="true">★</span>
        <span>{label}</span>
      </span>
    );
  }

  // 未涉及：置灰 + 不可点
  if (!link.available) {
    return (
      <span
        aria-disabled="true"
        data-cross-facet={link.facet}
        data-cross-facet-state="unavailable"
        className={[
          'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs',
          'border border-dashed border-slate-300 bg-slate-50 text-slate-400',
          'dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500',
          'opacity-60 cursor-not-allowed select-none',
        ].join(' ')}
        title={`该服务在「${link.label}」切面未涉及`}
      >
        <span>{label}</span>
        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">· 未涉及</span>
      </span>
    );
  }

  // 可用：白底 + 描边，可点
  return (
    <button
      type="button"
      onClick={() => onSelect?.(link.facet)}
      data-cross-facet={link.facet}
      data-cross-facet-state="available"
      aria-label={`切到「${link.label}」切面查看 ${serviceName}`}
      title={`切到「${link.label}」切面`}
      className={[
        'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium',
        'border border-slate-300 bg-white text-slate-700',
        'dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
        'hover:border-slate-500 hover:bg-slate-50 hover:text-slate-800',
        'dark:hover:border-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
        'dark:focus-visible:ring-offset-slate-900',
        'transition-colors cursor-pointer',
      ].join(' ')}
    >
      <span>{label}</span>
      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">→</span>
    </button>
  );
}

export default ServiceDrillDrawer;
