/**
 * MermaidLayeredGraph — 切面 5「架构总览」4 层 Mermaid 风分层图
 *
 * 与 DESIGN.md §8.1 视觉保持一致：
 *   - 4 个 div 垂直堆叠（flex-col）
 *     1) L5 入口层    (top)
 *     2) L3 鉴权层
 *     3) L4 业务编排  (5 个服务横排)
 *     4) L1 数据层    (5 个存储/中间件横排)
 *   - 每层结构：
 *       左侧   4px 色条 + 层号 (L5/L3/L4/L1) + 名称 + 描述
 *       右侧   服务卡片（或 L1 的存储/中间件 chip）横排
 *   - 层与层之间用 ↓ SVG 箭头连接，箭头中间可带"协议适配 / user_context 透传"等过渡文字
 *   - 右侧栏（absolute 浮）侧栏服务：鉴权管理后台 + 手机控制
 *
 * 交互：
 *   - 服务卡片点击 → onServiceSelect(id) → 父级 setService(id) → Drawer 打开 L1
 *   - 侧栏服务卡片点击同上
 *   - L1 数据层 chip（PostgreSQL/Redis/...）不可点击（不是 services.json 中的服务）
 *
 * 数据来源：
 *   - 分层位置 : src/data/architecture.ts  (LAYERS / SIDE_PANEL)
 *   - 服务元数据: src/data/services.json   (name_zh / name_en / domain)
 *
 * 受控：仅消费 onServiceSelect，自身无状态
 */

import services from '../data/services.json';
import { LAYERS, SIDE_PANEL, type ArchitectureLayer } from '../data/architecture';
import { WhyBanner } from './WhyBanner';
import { useHighlightedService } from '../hooks/useHighlightedService';

interface ServiceLite {
  id: string;
  name_zh: string;
  name_en: string;
  domain: string;
  domain_label: string;
}

const serviceList = services as ServiceLite[];
const serviceById = new Map(serviceList.map((s) => [s.id, s]));

// ─────────────────────────────────────────────────────────────────
// 业务域 → 主色（与 tailwind.config.js 的 domain.* 对应）
// 与 ServiceCard / DomainMap 保持一致，CEO 在各切面看同一服务时颜色稳定
// ─────────────────────────────────────────────────────────────────
const domainBorderClass: Record<string, string> = {
  infrastructure: 'border-domain-infra',
  'data-asset': 'border-domain-data-asset',
  'data-collection': 'border-domain-data-collect',
  'business-app': 'border-domain-biz-app',
  platform: 'border-domain-platform',
};

const domainAccentBg: Record<string, string> = {
  infrastructure: 'bg-domain-infra',
  'data-asset': 'bg-domain-data-asset',
  'data-collection': 'bg-domain-data-collect',
  'business-app': 'bg-domain-biz-app',
  platform: 'bg-domain-platform',
};

// ─────────────────────────────────────────────────────────────────
// 服务卡片（层内承载方块）
// 与 ServiceCard 视觉同源（圆角 / 阴影 / 字号 / 业务域边框色），
// 简化版本：去掉链路阶段行（架构图不强调阶段），
// 保留：中文名 16 / 英文名 12 / 业务域 10
// ─────────────────────────────────────────────────────────────────

function LayerServiceCard({
  service,
  isHighlighted,
  onSelect,
}: {
  service: ServiceLite;
  isHighlighted: boolean;
  onSelect: (id: string) => void;
}) {
  const borderCls = domainBorderClass[service.domain] ?? 'border-slate-300';

  return (
    <button
      type="button"
      onClick={() => onSelect(service.id)}
      data-arch-service={service.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
      aria-label={`查看 ${service.name_zh} 服务详情${isHighlighted ? ' · 当前选中' : ''}`}
      className={[
        'rounded-node border-[1.5px]',
        borderCls,
        'bg-white dark:bg-slate-800 shadow-node',
        'px-3 py-2.5 w-full min-w-[140px]',
        'text-left',
        'hover:shadow-md hover:border-slate-400',
        'dark:hover:border-slate-500',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
        'dark:focus-visible:ring-offset-slate-900',
        'transition-shadow cursor-pointer',
        // 跨切面高亮（task_006_02）：金边外环标识当前选中服务
        isHighlighted
          ? 'ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold'
          : '',
      ].join(' ')}
    >
      <div className="text-svc-zh font-medium text-slate-800 dark:text-slate-100 leading-tight">
        {service.name_zh}
      </div>
      <div className="text-svc-en text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
        {service.name_en}
      </div>
      <div className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight mt-1.5">
        · {service.domain_label}
      </div>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────
// 存储/中间件 chip（L1 数据层专用）
// 非 services.json 中的服务，不可点击；用统一中性灰色
// ─────────────────────────────────────────────────────────────────

function StorageChip({ label }: { label: string }) {
  return (
    <div
      data-arch-storage={label}
      className={[
        'rounded-node border-[1.5px] border-slate-300 bg-slate-50',
        'shadow-node px-3 py-2 min-w-[110px]',
        'text-center',
      ].join(' ')}
    >
      <div className="text-svc-zh font-medium text-slate-700 leading-tight">
        {label}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 单层（一个层）
// 布局：左色条 + 层号 + 名称 + 描述 | 右服务/存储横排
// ─────────────────────────────────────────────────────────────────

function LayerRow({
  layer,
  highlightedId,
  onSelect,
}: {
  layer: ArchitectureLayer;
  highlightedId: string | null;
  onSelect: (id: string) => void;
}) {
  // L1 数据层：右区是存储 chip（不可点击）
  // L5/L3/L4   ：右区是服务卡片（可点击）
  const isDataLayer = layer.level === 1;

  return (
    <div
      data-arch-layer={layer.level}
      className={[
        'rounded-node border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-node',
        'overflow-hidden',
      ].join(' ')}
    >
      <div className="flex flex-col md:flex-row items-stretch">
        {/* 左侧：4px 色条 + 层号 + 名称 + 描述 */}
        <div
          className={[
            'flex items-stretch',
            'md:w-[260px] shrink-0',
          ].join(' ')}
        >
          <div
            className={[
              'w-1 shrink-0',
              isDataLayer ? 'bg-slate-400' : 'bg-domain-infra',
            ].join(' ')}
            aria-hidden="true"
          />
          <div className="px-4 py-3 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-mono text-slate-400">
                L{layer.level}
              </span>
              <span className="text-sm font-semibold text-slate-800 leading-tight">
                {layer.name}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed mt-1.5">
              {layer.description}
            </p>
          </div>
        </div>

        {/* 右侧：服务卡片 / 存储 chip 横排 */}
        <div className="flex-1 px-4 py-3 md:border-l border-slate-200">
          {isDataLayer ? (
            <div
              className="flex flex-row flex-wrap gap-2"
              data-arch-storages={layer.level}
            >
              {(layer.storages ?? []).map((s) => (
                <StorageChip key={s} label={s} />
              ))}
            </div>
          ) : (
            <div
              className="flex flex-row flex-wrap gap-2"
              data-arch-services={layer.level}
            >
              {layer.services.length === 0 ? (
                <div className="text-svc-meta text-slate-400">（无服务）</div>
              ) : (
                layer.services.map((id) => {
                  const svc = serviceById.get(id);
                  if (!svc) {
                    // 服务在 services.json 中找不到时降级展示
                    return (
                      <div
                        key={id}
                        className="rounded-node border-[1.5px] border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 min-w-[140px] text-svc-meta text-slate-400"
                      >
                        {id} (未配置)
                      </div>
                    );
                  }
                  return (
                    <LayerServiceCard
                      key={id}
                      service={svc}
                      isHighlighted={highlightedId === id}
                      onSelect={onSelect}
                    />
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 层间 ↓ 箭头（带可选过渡文字）
// 文字默认来自 DESIGN.md §8.1：
//   L5 → L3 : "协议适配 / 路由"
//   L3 → L4 : "user_context 透传"
//   L4 → L1 : （无文字，单纯 ↓）
// ─────────────────────────────────────────────────────────────────

function LayerArrow({ hint }: { hint?: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center py-1"
      aria-hidden="true"
      data-arch-arrow
    >
      {hint && (
        <span className="text-[10px] text-slate-500 font-mono mb-0.5 px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
          {hint}
        </span>
      )}
      <svg
        width="22"
        height="22"
        viewBox="0 0 22 22"
        fill="none"
        className="shrink-0"
      >
        <path
          d="M11 2 L11 17 M4 11 L11 18 L18 11"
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
// 侧栏服务卡片（绝对定位浮在右侧）
// - 鉴权管理后台：紫色（platform 域）
// - 手机控制    ：绿色（business-app 域）
// 视觉与 LayerServiceCard 一致，仅位置不同
// ─────────────────────────────────────────────────────────────────

function SidePanelCard({
  service,
  isHighlighted,
  onSelect,
}: {
  service: ServiceLite;
  isHighlighted: boolean;
  onSelect: (id: string) => void;
}) {
  const borderCls = domainBorderClass[service.domain] ?? 'border-slate-300';
  const accentBg = domainAccentBg[service.domain] ?? 'bg-slate-400';

  return (
    <div
      className={[
        'rounded-node border-[1.5px]',
        borderCls,
        'bg-white dark:bg-slate-800 shadow-node',
        'overflow-hidden w-[200px]',
        // 跨切面高亮（task_006_02）：金边外环
        isHighlighted
          ? 'ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold'
          : '',
      ].join(' ')}
      data-arch-side-panel={service.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
    >
      <div className={`h-1 w-full ${accentBg}`} aria-hidden="true" />
      <button
        type="button"
        onClick={() => onSelect(service.id)}
        aria-label={`查看 ${service.name_zh} 服务详情${isHighlighted ? ' · 当前选中' : ''}`}
        className={[
          'block w-full text-left px-3 py-2.5',
          'hover:bg-slate-50 dark:hover:bg-slate-700',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
          'dark:focus-visible:ring-offset-slate-900',
          'transition-colors',
        ].join(' ')}
      >
        <div className="text-svc-zh font-medium text-slate-800 dark:text-slate-100 leading-tight">
          {service.name_zh}
        </div>
        <div className="text-svc-en text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
          {service.name_en}
        </div>
        <div className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight mt-1.5">
          · 侧栏 · {service.domain_label}
        </div>
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 侧栏标题（独立渲染：absolute 浮在最上方）
// ─────────────────────────────────────────────────────────────────

function SidePanelHeader() {
  return (
    <div
      data-arch-side-panel-header
      className="w-[200px] mb-2 px-3 py-2 rounded-node border border-dashed border-slate-300 bg-slate-50/60"
    >
      <div className="text-svc-zh font-semibold text-slate-700 leading-tight">
        侧栏
      </div>
      <div className="text-svc-meta text-slate-500 leading-tight mt-0.5">
        运营管理（不在主链）
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 主组件
// ─────────────────────────────────────────────────────────────────

export function MermaidLayeredGraph({
  onServiceSelect,
}: {
  onServiceSelect: (id: string) => void;
}) {
  // 跨切面高亮：URL ?service=<id> → 当前选中服务卡片金边高亮（task_006_02）
  const { highlightedId } = useHighlightedService();

  return (
    <section
      className="w-full relative"
      aria-label="架构总览 · 4 层 Mermaid 风分层图"
    >
      {/* 顶部 Banner（DESIGN.md §8.2） */}
      <WhyBanner
        tone="gray"
        text="为什么分层？分层的本质是「改一处不影响其他」——入口要换协议？只动 L5。权限策略要调整？只动 L3。新业务上线？只在 L4 加一个服务。存储要升级？只动 L1。每一层都能独立演进、独立扩容、独立替换。"
      />

      {/* 4 层堆叠 + 层间箭头 */}
      <div
        className="mt-6 flex flex-col gap-0 max-w-[920px]"
        data-mermaid-layered-graph
      >
        {LAYERS.map((layer, idx) => (
          <div key={layer.level}>
            <LayerRow
              layer={layer}
              highlightedId={highlightedId}
              onSelect={onServiceSelect}
            />
            {idx < LAYERS.length - 1 && (
              <LayerArrow
                hint={
                  // DESIGN.md §8.1 视觉里的层间过渡文字
                  layer.level === 5
                    ? '协议适配 / 路由'
                    : layer.level === 3
                    ? 'user_context 透传'
                    : undefined
                }
              />
            )}
          </div>
        ))}
      </div>

      {/* 双视角说明 callout（DESIGN.md §8.3）
          解释为什么 API 网关在 3.1 数据流里是"出口"，在 8.1 架构里是"入口"——
          技术上是同一道门，业务上来回都用。 */}
      <details
        data-arch-dual-view-callout
        className="mt-6 max-w-[920px] rounded-node border border-amber-200 bg-amber-50/40 shadow-node overflow-hidden"
      >
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-amber-900 hover:bg-amber-50/80 transition-colors list-none flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block w-4 h-4 text-amber-600"
          >
            ▸
          </span>
          为什么 API 网关在 3.1 数据流里是出口，在 8.1 架构里是入口？
        </summary>
        <div className="px-4 pb-4 text-sm text-slate-700 leading-relaxed space-y-2 border-t border-amber-200/60 pt-3">
          <p>两个视角都对：</p>
          <ul className="list-disc list-inside space-y-1.5 ml-2 marker:text-amber-500">
            <li>
              <span className="font-medium">技术视角（8.1）：</span>API 网关是
              L5 入口层——所有外部请求的统一入口（包括客户查询、内部调用）。
            </li>
            <li>
              <span className="font-medium">业务视角（3.1）：</span>API 网关在数据流的"客户"阶段——处理完的业务数据从这里送给客户终端，作为"出口通道"。
            </li>
          </ul>
          <p className="text-slate-600">
            一句话：技术上同一道门，业务上来回都用。CEO
            看不同切面时看到的位置不同，是视角差异，不是设计矛盾。
          </p>
        </div>
      </details>

      {/* 侧栏（absolute 浮右侧） */}
      <aside
        className="hidden xl:flex absolute top-0 right-0 flex-col items-stretch"
        aria-label="运营管理侧栏"
        data-arch-side-panel-aside
      >
        <SidePanelHeader />
        {SIDE_PANEL.map((id) => {
          const svc = serviceById.get(id);
          if (!svc) {
            return (
              <div
                key={id}
                className="mt-3 rounded-node border-[1.5px] border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 w-[200px] text-svc-meta text-slate-400"
              >
                {id} (未配置)
              </div>
            );
          }
          return (
            <div key={id} className="mt-3">
              <SidePanelCard
                service={svc}
                isHighlighted={highlightedId === svc.id}
                onSelect={onServiceSelect}
              />
            </div>
          );
        })}
      </aside>
    </section>
  );
}

export default MermaidLayeredGraph;
