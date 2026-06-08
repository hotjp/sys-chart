/**
 * architecture — 切面 5「架构总览」4 层堆叠数据
 *
 * 与 DESIGN.md §8.1 视觉 + 附录 A 服务↔层 速查保持一致：
 *   - L5 入口层   : API 网关（统一收口）
 *   - L3 鉴权层   : 鉴权中心（统一身份 / 权限 / 限流）
 *   - L4 业务编排 : 5 个业务服务横排（数据服务 / 标签感知 / 舆情运营 / 舆情调度 / 爬虫中台）
 *   - L1 数据层   : PostgreSQL / Redis / Kafka / MongoDB / OSS（事务/缓存/消息/对象存储）
 *
 * 侧栏（运营管理）：
 *   - 鉴权管理后台（Auth Admin Console）：平台自身使用
 *   - 手机控制（Phone Control）：平行工具型，不在数据流
 *
 * 该文件是"层"和"服务"绑定的硬编码事实表（task_005_04 落地），
 * 与 src/data/services.json 解耦——services.json 是节点元数据，
 * architecture.ts 是分层位置（与切面 4 业务域、附录 A 三方一致）。
 */

export interface ArchitectureLayer {
  /** 层号（1/3/4/5，与 architecture.md / DESIGN.md §8.1 一致） */
  level: 1 | 3 | 4 | 5;
  /** 层的中文名（CEO 视角） */
  name: string;
  /** 层的业务说明（1 句话，WhyBanner 风格的解释） */
  description: string;
  /** 该层承载的服务 id 列表（来自 services.json.id） */
  services: string[];
  /**
   * 仅 L1 数据层使用：承载的"存储/中间件"标签
   * （PostgreSQL / Redis / Kafka / MongoDB / OSS）
   * 其它层不填。
   */
  storages?: string[];
}

export const LAYERS: ArchitectureLayer[] = [
  {
    level: 5,
    name: 'L5 入口层',
    description: '统一收口，所有外部请求必经；以后接新客户端只动这层',
    services: ['api-gateway'],
  },
  {
    level: 3,
    name: 'L3 鉴权层',
    description: '统一身份、权限、限流；安全与合规集中处理',
    services: ['auth-center'],
  },
  {
    level: 4,
    name: 'L4 业务编排',
    description: '业务逻辑在这里装配；新业务接入主要在这一层扩张',
    services: [
      'data-service',
      'tag-sense',
      'opinion-service',
      'public-opinion-scheduler',
      'crawler-platform',
    ],
  },
  {
    level: 1,
    name: 'L1 数据层',
    description: '事务、缓存、消息、对象存储——所有数据沉淀在这里',
    services: [],
    storages: ['PostgreSQL', 'Redis', 'Kafka', 'MongoDB', 'OSS'],
  },
];

/**
 * 侧栏：不在 4 层主链路里、但仍是中台一部分的服务
 *  - auth-admin-console：平台自身使用（账号/权限管理界面）
 *  - phone-control    ：平行工具型，AI 任务执行端（DESIGN.md 附录 A 注释）
 *
 * 渲染上以 absolute 浮在 4 层堆叠图右侧，作为"运营管理"补充视角。
 */
export const SIDE_PANEL: string[] = ['auth-admin-console', 'phone-control'];
