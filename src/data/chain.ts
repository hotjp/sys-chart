/**
 * 7 段式数据流转链路（切面 1 默认入口）
 *
 * 与 DESIGN.md §3 + §10.2 保持一致：
 *   - 阶段 1 为外部数据源（非中台服务）
 *   - 阶段 5/6 共同构成"舆情判断"业务概念 → 金框高亮
 *   - 阶段 7 客户终点（出口通道 + 客户终端）
 *
 * 金框高亮（isGoldStage）由 services.json 中
 * `in_chain_concept === '舆情判断'` 字段驱动：阶段里只要有一个服务
 * 命中，金框就亮。后续 services.json 增减"舆情判断"覆盖服务时，
 * 链路图会自动跟着亮，不需要再动本文件。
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
  },
  {
    stage: 6,
    label: '业务应用',
    services: ['opinion-service'],
    dataState: '业务可调用',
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

/** 业务概念名称（金框 + 阶段间连线标注共用） */
export const GOLD_CONCEPT_NAME = '舆情判断';

/** 业务概念配色（金 #D4AF37 / 浅金 #FEF3C7） */
export const GOLD_CONCEPT_COLORS = {
  /** 阶段 5+6 之间的连线标注文字 */
  connectorLabel: `${GOLD_CONCEPT_NAME} ★ 业务概念`,
  /** 浅金底（卡片底色，对应 tailwind bg-[#FEF3C7]） */
  softBg: '#FEF3C7',
  /** 金色描边（卡片/连线主色，对应 tailwind ring-[#D4AF37]） */
  gold: '#D4AF37',
} as const;

interface ServiceLike {
  id: string;
  in_chain_concept?: string | null;
}

/**
 * 判断一个阶段是否需要金框高亮：
 * 遍历该 stage 承载的所有服务，只要任一服务的
 * `in_chain_concept === GOLD_CONCEPT_NAME`，就返回 true。
 *
 * 这样 services.json 后续增减"舆情判断"覆盖服务时，链路图自动跟着亮。
 */
export function isGoldStage(stage: ChainStage, services: ServiceLike[]): boolean {
  const goldSet = new Set(stage.services);
  return services.some(
    (svc) => goldSet.has(svc.id) && svc.in_chain_concept === GOLD_CONCEPT_NAME,
  );
}

// ─────────────────────────────────────────────────────────────────
// L2 关系视图：根据 serviceId 在 CHAIN 中的位置，提取上下游节点
// 与 DESIGN.md §4.3 L2 关系展开配套；Drawer's "看它在数据流里怎么连" 调用
// ─────────────────────────────────────────────────────────────────

/**
 * 关系视图中的一个节点：
 * - id:            服务 id（外部数据源时为 'external:<sourceId>'）
 * - displayId:     渲染时回退用的原始 id（外部数据源时为 sourceId）
 * - stage:         阶段编号
 * - stageLabel:    阶段名（CEO 视角）
 * - dataState:     该阶段产出的数据形态（用于箭头上的过渡文字）
 * - isExternal:    是否为外部数据源（仅 upstream 段可能出现）
 */
export interface ChainPositionNode {
  id: string;
  displayId: string;
  stage: number;
  stageLabel: string;
  dataState: string;
  isExternal: boolean;
}

/**
 * L2 关系视图所需的结构：
 * - upstream:   current 之前所有阶段承载的服务 / 外部数据源
 * - current:    当前服务所在阶段
 * - downstream: current 之后所有阶段承载的服务
 */
export interface ChainPosition {
  upstream: ChainPositionNode[];
  current: ChainPositionNode;
  downstream: ChainPositionNode[];
}

function buildNode(
  rawId: string,
  stage: ChainStage,
  isExternal: boolean,
): ChainPositionNode {
  return {
    // 对外 id 加上前缀避免与服务 id 撞 key（外部数据源不在 services.json 中）
    id: isExternal ? `external:${rawId}` : rawId,
    displayId: rawId,
    stage: stage.stage,
    stageLabel: stage.label,
    dataState: stage.dataState,
    isExternal,
  };
}

/**
 * 根据 serviceId 找出它在链路里的位置（上游 / 当前 / 下游）。
 *
 * 规则：
 * 1. serviceId 必须出现在 chain[*].services 中，否则返回 null（不在数据流里）
 * 2. upstream = current 之前所有阶段中 stage.services 的服务（按阶段顺序）
 *    若某阶段无 services 但有 externalSources，纳入外部数据源
 * 3. downstream = current 之后所有阶段中 stage.services 的服务
 *
 * 名字字段（name）由调用方在渲染时通过 services.json 解析：
 * - 内部服务（id 命中 services.json）：用 name_zh
 * - 外部数据源（id 前缀 'external:'）：用 EXTERNAL_SOURCE_LABELS
 */
export function getChainPosition(
  serviceId: string,
  chain: ChainStage[],
): ChainPosition | null {
  const currentIdx = chain.findIndex((s) => s.services.includes(serviceId));
  if (currentIdx === -1) return null;

  const currentStage = chain[currentIdx];

  const upstream: ChainPositionNode[] = [];
  for (let i = 0; i < currentIdx; i++) {
    const stage = chain[i];
    if (stage.services.length > 0) {
      for (const svcId of stage.services) {
        upstream.push(buildNode(svcId, stage, false));
      }
    } else if (stage.externalSources && stage.externalSources.length > 0) {
      for (const src of stage.externalSources) {
        upstream.push(buildNode(src, stage, true));
      }
    }
  }

  const downstream: ChainPositionNode[] = [];
  for (let i = currentIdx + 1; i < chain.length; i++) {
    const stage = chain[i];
    if (stage.services.length > 0) {
      for (const svcId of stage.services) {
        downstream.push(buildNode(svcId, stage, false));
      }
    }
  }

  return {
    upstream,
    current: buildNode(serviceId, currentStage, false),
    downstream,
  };
}

/** 节点 displayId 是否有外部数据源前缀 */
export function isExternalChainId(id: string): boolean {
  return id.startsWith('external:');
}

/** 从带前缀的 id 中拆出原始 key（外部数据源 id 或服务 id） */
export function stripExternalPrefix(id: string): string {
  return id.startsWith('external:') ? id.slice('external:'.length) : id;
}
