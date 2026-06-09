/**
 * ServiceCard — 服务节点统一格式（DESIGN.md §12.3）
 *
 * 服务卡片（业务节点）的标准组件，承载 4 行字号的层级关系：
 *   1. 中文名        16px（业务语言，font-medium；金框版 font-semibold）
 *   2. 英文名        12px 灰（辅助识别）
 *   3. 链阶段        10px 更小灰（链路阶段定位）
 *   4. 业务域        10px 最小灰（业务归属）
 *
 * 视觉锚点：
 *   - 圆角 8px（rounded-node）
 *   - 边框 1.5px（border-[1.5px]）
 *   - 阴影：shadow-node（与设计稿保持一致）
 *
 * 三种状态：
 *   - 默认：根据 `service.domain` 走对应业务域边框色（白底）
 *   - isGold=true：舆情判断金框版（border-concept-gold + 浅金底 + ★ 标识）
 *   - isCustomer=true：客户终点（灰底）
 *   - isHighlighted=true：跨切面选中态（外环 ring-2 ring-concept-gold）—— task_006_02
 *
 * 外部可控制点：
 *   - isGold / isCustomer / isHighlighted 由父级（链路图、域图等）按业务规则传入
 *   - onClick 由父级注入（默认空函数，组件本身不维护选中态）
 */

import servicesData from '../data/services.json';
import {
  GOLD_CONCEPT_COLORS,
  GOLD_CONCEPT_NAME,
} from '../data/chain';

/** 与 services.json 对齐的核心字段（最小可用集，链路上必看） */
export interface Service {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  domain: string;
  domain_label: string;
  in_chain_concept: string | null;
}

interface ServiceCardProps {
  service: Service;
  /** 是否为"舆情判断"业务概念核心环节（阶段 5+6） */
  isGold?: boolean;
  /** 是否为客户终点（如 API 网关作为出口通道时） */
  isCustomer?: boolean;
  /**
   * 是否被跨切面高亮（task_006_02 / DESIGN.md §9.1）。
   * 启用后外环加 `ring-2 ring-concept-gold ring-offset-2 ring-offset-white`，
   * 与 in_chain_concept 的"金框业务概念"叠加时仍可辨识（外环 + 内边）。
   */
  isHighlighted?: boolean;
  /** L0 悬停 tooltip 文案（DESIGN.md §4.2，原生 HTML title） */
  title?: string;
  /** 点击节点（父级通常用来开 Drawer / 高亮联动） */
  onClick?: (id: string) => void;
}

/** 业务域 → 边框色（与 tailwind.config.js 的 domain.* 对应） */
const domainBorderClass: Record<string, string> = {
  infrastructure: 'border-domain-infra',
  'data-asset': 'border-domain-data-asset',
  'data-collection': 'border-domain-data-collect',
  'business-app': 'border-domain-biz-app',
  platform: 'border-domain-platform',
};

/**
 * 由 service 自身 in_chain_concept 推断 isGold（便于切面 4 业务域图
 * 等场景直接复用本组件，不必每个父级都显式传 isGold）。
 *
 * 显式传入的 `isGold` 优先级更高 —— 父级若有特殊业务判断（如"阶段 5
 * 整体金框 + 任意服务都按金框渲染"），按父级为准。
 */
function deriveIsGold(service: Service): boolean {
  return service.in_chain_concept === GOLD_CONCEPT_NAME;
}

/**
 * 标准服务节点卡片（DESIGN.md §12.3）。
 */
export function ServiceCard({
  service,
  isGold: isGoldProp,
  isCustomer = false,
  isHighlighted = false,
  title,
  onClick,
}: ServiceCardProps) {
  const isGold = isGoldProp ?? deriveIsGold(service);

  // ─── 容器边框 / 底色 ───────────────────────────────────────
  // 优先级：金框 > 客户终点（灰底）> 业务域边框（白底）
  // 金框版：白底 + 金色描边 + 左侧 3px 金条作为视觉锚点（弱化原"整片金底"过重感）
  let containerCls: string;
  if (isGold) {
    containerCls =
      'border border-r-[1.5px] border-t-[1.5px] border-b-[1.5px] border-concept-gold border-l-[3px] bg-white dark:bg-slate-800';
  } else if (isCustomer) {
    containerCls = 'border-[1.5px] border-slate-400 bg-slate-200 dark:bg-slate-700 dark:border-slate-500';
  } else {
    containerCls = `border-[1.5px] ${
      domainBorderClass[service.domain] ?? 'border-slate-300 dark:border-slate-600'
    } bg-white dark:bg-slate-800`;
  }

  // ─── 跨切面高亮（task_006_02）────────────────────────────
  // 金边外环叠加在最外层；与金框业务概念可共存（金框 = 内边 + 底色，外环 = 视觉锚点）
  const highlightCls = isHighlighted
    ? 'ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas'
    : '';

  // ─── 中文名：金框版加粗（更显眼）────────────────────────────
  const zhCls = isGold
    ? 'text-svc-zh font-semibold text-slate-900 dark:text-slate-100'
    : isCustomer
    ? 'text-svc-zh font-semibold text-slate-700 dark:text-slate-200'
    : 'text-svc-zh font-medium text-slate-800 dark:text-slate-100';

  // ─── 链阶段行：默认走 slate-500 ──────────────────────────────
  const stageCls = 'text-svc-meta text-slate-500 dark:text-slate-400';

  // ─── 业务域行：最小灰，永远是 slate-400 ─────────────────────
  const domainCls = 'text-svc-meta text-slate-400 dark:text-slate-500';

  const handleClick = () => onClick?.(service.id);
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <div
      className={`relative rounded-node ${containerCls} ${highlightCls} shadow-node px-3 py-2.5 w-full h-full flex flex-col ${
        onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''
      } focus:outline-none focus:ring-2 focus:ring-slate-400`}
      title={title}
      data-service-id={service.id}
      data-gold={isGold ? 'true' : undefined}
      data-customer={isCustomer ? 'true' : undefined}
      data-highlighted={isHighlighted ? 'true' : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick ? handleClick : undefined}
      onKeyDown={onClick ? handleKeyDown : undefined}
      aria-label={
        onClick
          ? `查看 ${service.name_zh} 详情${
              isGold ? `（${GOLD_CONCEPT_COLORS.connectorLabel}）` : ''
            }${isHighlighted ? ' · 当前选中' : ''}`
          : undefined
      }
    >
      {/* 金框版右上角徽章：「★ 金框」pill（B3 修复：原嵌在阶段行尾部、读起来别扭） */}
      {isGold && (
        <span
          className="absolute -top-1.5 right-2 inline-flex items-center gap-0.5 rounded-full border bg-amber-50 dark:bg-amber-900/50 px-1.5 py-px text-[9px] font-semibold tracking-wide shadow-sm"
          style={{
            borderColor: GOLD_CONCEPT_COLORS.gold,
            color: GOLD_CONCEPT_COLORS.gold,
          }}
          aria-hidden="true"
        >
          <span>★</span>
          <span>金框</span>
        </span>
      )}

      {/* 1. 中文名 16px */}
      <div className={`${zhCls} leading-tight`}>{service.name_zh}</div>

      {/* 2. 英文名 12px 灰 */}
      <div className="text-svc-en text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
        {service.name_en}
      </div>

      {/* 3. 链阶段 10px 更小灰（链阶段名） */}
      <div className={`${stageCls} leading-tight mt-1.5`}>
        阶段{service.chain_stage ?? '—'} {service.chain_stage_label}
      </div>

      {/* 4. 业务域 10px 最小灰 —— mt-auto 推到底部，让卡片视觉填充 */}
      <div className={`${domainCls} leading-tight mt-auto pt-1`}>
        · {service.domain_label}
      </div>
    </div>
  );
}

/** 默认导出：保持与命名导入一致的习惯 */
export default ServiceCard;

/** 便捷工具：从 services.json 直接取单个服务（供父级快速取数据） */
export function getServiceById(id: string): Service | undefined {
  return (servicesData as Service[]).find((s) => s.id === id);
}
