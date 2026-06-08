/**
 * 5 业务域配色 tokens
 *
 * 来源：DESIGN.md 11.3.1 业务域配色（用于 7.1 业务域图、节点边框色）
 *
 * | 业务域   | 主题色         | 含义联想       |
 * |----------|----------------|----------------|
 * | 基础设施 | 深灰 #475569   | 底座、稳定     |
 * | 数据资产 | 蓝   #3B82F6   | 数据、价值     |
 * | 数据采集 | 橙   #F59E0B   | 执行、活力     |
 * | 业务应用 | 绿   #10B981   | 应用、增长     |
 * | 平台管理 | 紫   #8B5CF6   | 管理、平台     |
 *
 * 与 src/data/domains.json（task_005_01）id / hex / bgClass 完全一致。
 * 与 tailwind.config.js `colors.domain.*` 保持同源（不同 key 命名，相同 hex）。
 *
 * 设计约束：
 *   - 使用 `as const` 收窄字面量类型，避免运行时被改写
 *   - DomainId 由 DOMAIN_HEX 派生，新增/删除域时类型自动同步
 *   - 每域提供 bg / text / ring 三类 Tailwind class，覆盖背景、文字、聚焦环场景
 */

/** 5 业务域 → 主题色 hex（DESIGN.md 11.3.1） */
export const DOMAIN_HEX = {
  'data-collect': '#F59E0B',
  'data-asset': '#3B82F6',
  'business-app': '#10B981',
  'infrastructure': '#475569',
  'platform': '#8B5CF6',
} as const;

/** 业务域 ID（由 DOMAIN_HEX 派生，类型唯一真源） */
export type DomainId = keyof typeof DOMAIN_HEX;

/** 业务域元数据条目（hex + 多种 Tailwind class + 中文展示） */
export interface DomainMeta {
  /** 中文标签，用于侧边栏 / 图标题 */
  label: string;
  /** 主题色 hex，用于内联 style / SVG fill / stroke */
  color: string;
  /** 背景色 Tailwind class（如节点底色） */
  bgClass: string;
  /** 文字色 Tailwind class（如标签文字） */
  textClass: string;
  /** 边框 / 聚焦环 Tailwind class（如选中态） */
  ringClass: string;
  /** 域定位一句话，与 7.1 业务域图副标题对齐 */
  tagline: string;
}

/**
 * 5 业务域元数据映射
 *
 * 顺序按 DESIGN.md 11.3.1 表格：数据采集 → 数据资产 → 业务应用 → 基础设施 → 平台管理。
 */
export const DOMAIN_META: Record<DomainId, DomainMeta> = {
  'data-collect': {
    label: '数据采集域',
    color: '#F59E0B',
    bgClass: 'bg-amber-500',
    textClass: 'text-amber-500',
    ringClass: 'ring-amber-500',
    tagline: '任务怎么派',
  },
  'data-asset': {
    label: '数据资产域',
    color: '#3B82F6',
    bgClass: 'bg-blue-500',
    textClass: 'text-blue-500',
    ringClass: 'ring-blue-500',
    tagline: '数据怎么沉淀',
  },
  'business-app': {
    label: '业务应用域',
    color: '#10B981',
    bgClass: 'bg-emerald-500',
    textClass: 'text-emerald-500',
    ringClass: 'ring-emerald-500',
    tagline: '对外怎么用',
  },
  'infrastructure': {
    label: '基础设施域',
    color: '#475569',
    bgClass: 'bg-slate-600',
    textClass: 'text-slate-600',
    ringClass: 'ring-slate-600',
    tagline: '所有请求必经',
  },
  'platform': {
    label: '平台管理域',
    color: '#8B5CF6',
    bgClass: 'bg-violet-500',
    textClass: 'text-violet-500',
    ringClass: 'ring-violet-500',
    tagline: '平台自己用',
  },
};
