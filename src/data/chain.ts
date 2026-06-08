/**
 * 7 段式数据流转链路（切面 1 默认入口）
 *
 * 与 DESIGN.md §3 + §10.2 保持一致：
 *   - 阶段 1 为外部数据源（非中台服务）
 *   - 阶段 5/6 共同构成"舆情判断"业务概念 → 金框高亮
 *   - 阶段 7 客户终点（出口通道 + 客户终端）
 *
 * 本文件硬编码业务链；不会随 docs 变化。后续 task_003_02 会让
 * `isGoldConcept` 由 services.json 的 `in_chain_concept` 字段驱动。
 */

export interface ChainStage {
  /** 阶段编号 1~7 */
  stage: number;
  /** 阶段名（CEO 视角，业务话术） */
  label: string;
  /** 该阶段承载的中台服务 id（对应 services.json.id） */
  services: string[];
  /** 仅阶段 1：外部数据源 id */
  externalSources?: string[];
  /** 该阶段产出的数据形态（CEO 看的语言） */
  dataState: string;
  /** 是否为外部（非中台）阶段，渲染时灰底虚线 */
  isExternal?: boolean;
  /** 是否属于"舆情判断"业务概念，渲染时金框高亮 */
  isGoldConcept?: boolean;
  /** 是否为客户终点，渲染时额外追加客户终端方块 */
  isCustomer?: boolean;
}

export const CHAIN: ChainStage[] = [
  {
    stage: 1,
    label: '原始数据',
    services: [],
    externalSources: ['weibo', 'douyin', 'xiaohongshu', 'douban'],
    dataState: '原始数据',
    isExternal: true,
  },
  {
    stage: 2,
    label: '采集',
    services: ['crawler-platform'],
    dataState: '临时数据',
  },
  {
    stage: 3,
    label: '调度',
    services: ['public-opinion-scheduler'],
    dataState: '任务数据',
  },
  {
    stage: 4,
    label: '标准化',
    services: ['data-service'],
    dataState: '标准化数据',
  },
  {
    stage: 5,
    label: '标签化',
    services: ['tag-sense'],
    dataState: '标签化数据',
    isGoldConcept: true,
  },
  {
    stage: 6,
    label: '业务应用',
    services: ['opinion-service'],
    dataState: '业务可调用',
    isGoldConcept: true,
  },
  {
    stage: 7,
    label: '客户',
    services: ['api-gateway'],
    dataState: '客户已使用',
    isCustomer: true,
  },
];

/** 外部数据源 id → 中文展示名 */
export const EXTERNAL_SOURCE_LABELS: Record<string, string> = {
  weibo: '微博',
  douyin: '抖音',
  xiaohongshu: '小红书',
  douban: '豆瓣',
};
