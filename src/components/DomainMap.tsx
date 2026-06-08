/**
 * DomainMap — 切面 4「业务域划分」5 大色块方块图
 *
 * 与 DESIGN.md §7.1 / §11.3.1 一致：
 *   - 5 个大色块 flex 横排
 *   - 每个色块：顶部 4px 色条 + 标题（16px 白字）+ tagline（10px 浅色）+ 服务 bullet 列表
 *   - 服务 bullet 点击触发 onServiceSelect(id) → 父级 setService → Drawer 打开
 *   - 颜色严格按 11.3 配色表：橙 #F59E0B / 蓝 #3B82F6 / 绿 #10B981 / 深灰 #475569 / 紫 #8B5CF6
 *
 * 数据来源：
 *   - 域配置：src/data/domains.json（id / label / color / tagline / serviceIds）
 *   - 服务元数据：src/data/services.json（name_zh / name_en / domain）
 *   - 顶部 WhyBanner 文案：DESIGN.md §7.2「9 个服务不是拍脑袋拆的，是按业务域组织的」
 *
 * 与 useServiceState 的衔接：
 *   - 服务 bullet 点击 → onServiceSelect(id) → 父级 setService(id) → Drawer 弹出 L1 业务
 *   - 组件完全受控：父级传入 onServiceSelect，自身无状态
 */

import { Fragment } from 'react';
import services from '../data/services.json';
import domainsData from '../data/domains.json';
import { WhyBanner } from './WhyBanner';
import { useHighlightedService } from '../hooks/useHighlightedService';

interface ServiceLite {
  id: string;
  name_zh: string;
  name_en: string;
  domain: string;
}

interface Domain {
  id: string;
  label: string;
  color: string;
  bgClass: string;
  ringClass: string;
  tagline: string;
  serviceIds: string[];
}

interface DomainsData {
  domains: Domain[];
}

const serviceList = services as ServiceLite[];
const serviceById = new Map(serviceList.map((s) => [s.id, s]));
const domainConfig = domainsData as DomainsData;

// ─────────────────────────────────────────────────────────────────
// 单个色块
// ─────────────────────────────────────────────────────────────────

function DomainBlock({
  domain,
  servicesInBlock,
  highlightedId,
  onServiceSelect,
}: {
  domain: Domain;
  servicesInBlock: ServiceLite[];
  highlightedId: string | null;
  onServiceSelect: (id: string) => void;
}) {
  return (
    <div
      className="flex-1 min-w-[180px] rounded-node overflow-hidden border border-slate-200 dark:border-slate-700 shadow-node bg-white dark:bg-slate-800"
      data-domain={domain.id}
      aria-label={`${domain.label} · ${domain.tagline}`}
    >
      {/* 顶部 4px 色条 */}
      <div
        className="h-1 w-full"
        style={{ backgroundColor: domain.color }}
        aria-hidden="true"
      />

      {/* 标题区：色块底 + 白字 + tagline */}
      <div
        className="px-4 py-3"
        style={{ backgroundColor: domain.color }}
        data-domain-header={domain.id}
      >
        <div className="text-svc-zh font-semibold text-white leading-tight">
          {domain.label}
        </div>
        <div className="text-svc-meta text-white/80 leading-tight mt-1">
          —— {domain.tagline}
        </div>
      </div>

      {/* 服务 bullet 列表 */}
      <ul className="px-4 py-3 space-y-1.5" data-domain-services={domain.id}>
        {servicesInBlock.length === 0 ? (
          <li className="text-svc-meta text-slate-400 dark:text-slate-500">（暂无服务）</li>
        ) : (
          servicesInBlock.map((svc) => {
            const isHighlighted = highlightedId === svc.id;
            return (
              <li key={svc.id}>
                <button
                  type="button"
                  onClick={() => onServiceSelect(svc.id)}
                  data-domain-service={svc.id}
                  data-highlighted={isHighlighted ? 'true' : undefined}
                  aria-label={`查看 ${svc.name_zh} 服务详情${isHighlighted ? ' · 当前选中' : ''}`}
                  className={[
                    'w-full text-left',
                    'flex items-baseline gap-2',
                    'rounded-md px-2 py-1.5',
                    'hover:bg-slate-50',
                    'dark:hover:bg-slate-700',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
                    'dark:focus-visible:ring-offset-slate-900',
                    'transition-colors',
                    // 跨切面高亮（task_006_02）：金边外环 + 浅金底标识当前选中服务
                    isHighlighted
                      ? 'ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas bg-amber-50/60 dark:bg-amber-900/40'
                      : '',
                  ].join(' ')}
                >
                  <span
                    className={
                      isHighlighted
                        ? 'text-concept-gold leading-none select-none'
                        : 'text-slate-400 dark:text-slate-500 leading-none select-none'
                    }
                    aria-hidden="true"
                  >
                    {isHighlighted ? '★' : '•'}
                  </span>
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-tight">
                    {svc.name_zh}
                  </span>
                  <span className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight">
                    {svc.name_en}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 主组件
// ─────────────────────────────────────────────────────────────────

export function DomainMap({
  onServiceSelect,
}: {
  onServiceSelect: (id: string) => void;
}) {
  // 跨切面高亮：URL ?service=<id> → 当前选中服务 bullet 金边高亮（task_006_02）
  const { highlightedId } = useHighlightedService();

  return (
    <section className="w-full" aria-label="业务域划分 · 5 大色块">
      {/* 顶部 Banner（DESIGN.md §7.2） */}
      <WhyBanner
        tone="blue"
        text="9 个服务不是拍脑袋拆的，是按业务域组织的——5 个域、5 个团队、5 条业务线，互不拖后腿。谁要改什么、影响范围多大，看图就知道。"
      />

      {/* 5 个大色块 flex 横排 */}
      <div
        className="mt-6 flex flex-row items-stretch gap-4 overflow-x-auto pb-2"
        data-domain-map
        role="list"
      >
        {domainConfig.domains.map((domain) => {
          // 域内服务（按 domains.json 的 serviceIds 顺序）
          const servicesInBlock = domain.serviceIds
            .map((id) => serviceById.get(id))
            .filter((s): s is ServiceLite => Boolean(s));

          return (
            <Fragment key={domain.id}>
              <div role="listitem" className="flex-1 min-w-[180px]">
                <DomainBlock
                  domain={domain}
                  servicesInBlock={servicesInBlock}
                  highlightedId={highlightedId}
                  onServiceSelect={onServiceSelect}
                />
              </div>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

export default DomainMap;
