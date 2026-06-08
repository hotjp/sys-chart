/**
 * crossFacet — 跨切面穿越链接可用性判定（DESIGN.md §9.1）
 *
 * 背景：
 *   Drawer 顶部需要展示 5 个"在别的视图里看它"链接（覆盖 5 切面）。
 *   对于某些服务，它在某些切面里没有对应节点（典型：phone-control
 *   不在 chain 链路里；tag-sense 不在 4 张提效卡的 steps 里）。
 *   此时该切面链接要置灰，并显示"未涉及"。
 *
 * 规则（按 facet 维度）：
 *   - chain  : 服务在 CHAIN 任一阶段 → available
 *   - roles  : 任意角色 matrix 含此服务（除 'n'） → available
 *   - value  : scenarios 任一卡 steps 含此服务
 *              简化：按 step.action 文本中是否出现服务中文名判断
 *              （scenarios.json 暂无结构化 service 引用，先用文本包含）
 *   - domain : services.json 的 domain 字段在 domains.json 任一 serviceIds → available
 *   - arch   : architecture.ts 任一 LAYERS 的 services 数组 → available
 *
 * 约束：
 *   - 该文件**只读** chain.ts / domains.json / architecture.ts / roles.json / scenarios.json
 *   - 不写 services.json / chain.ts 等被列为"不动"的源数据
 */

import type { Service } from '../components/ServiceCard';
import { CHAIN, type ChainStage } from '../data/chain';
import { LAYERS } from '../data/architecture';
import type { FacetKey } from './urlState';

import domainsData from '../data/domains.json';
import rolesData from '../data/roles.json';
import scenariosData from '../data/scenarios.json';

// ─────────────────────────────────────────────────────────────────
// 静态数据结构最小化类型（避免直接 import 业务组件的复杂类型）
// ─────────────────────────────────────────────────────────────────

interface DomainEntry {
  id: string;
  serviceIds?: string[];
}

interface RolesData {
  matrix: Record<string, Record<string, 'd' | 'o' | 'n'>>;
}

interface ScenarioStep {
  stage: number;
  stageLabel: string;
  action: string;
}

interface Scenario {
  id: string;
  title: string;
  past: string;
  future: string;
  saving: string;
  steps: ScenarioStep[];
}

const domains: DomainEntry[] =
  (domainsData as { domains: DomainEntry[] }).domains ?? [];
const rolesMatrix: RolesData['matrix'] =
  (rolesData as RolesData).matrix ?? {};
const scenarios: Scenario[] = Array.isArray(scenariosData)
  ? (scenariosData as Scenario[])
  : [];

// ─────────────────────────────────────────────────────────────────
// 5 切面静态定义（与 FacetTabBar 保持同序）
// ─────────────────────────────────────────────────────────────────

/**
 * 单个"在别的视图里看它"链接的渲染信息。
 *
 * - facet       : 切面 key（chain/roles/value/domain/arch）
 * - label       : 中文标签（用于按钮文案）
 * - available   : 该服务是否在该切面有节点；false 时按钮置灰 + 显示"未涉及"
 */
export interface CrossFacetLink {
  facet: FacetKey;
  label: string;
  available: boolean;
}

const FACET_LABELS: Record<FacetKey, string> = {
  chain: '数据流转',
  roles: '多角色多场景',
  value: '未来提效',
  domain: '业务域划分',
  arch: '架构总览',
};

const FACET_ORDER: ReadonlyArray<FacetKey> = [
  'chain',
  'roles',
  'value',
  'domain',
  'arch',
];

// ─────────────────────────────────────────────────────────────────
// 5 个判定函数：每个独立、可单测、纯函数
// ─────────────────────────────────────────────────────────────────

/**
 * chain 维度：服务在 CHAIN 任一阶段的 services 数组中。
 * chain_stage 不为 null 即可直接命中（与 CHAIN 同步）。
 */
function isInChain(service: Service, chain: ChainStage[]): boolean {
  if (service.chain_stage == null) return false;
  return chain.some((s) => s.services.includes(service.id));
}

/**
 * roles 维度：任意角色 matrix 含此服务（除 'n'）。
 * 'd' = 直接使用 / 'o' = 间接接触。
 */
function isInRoles(service: Service, matrix: RolesData['matrix']): boolean {
  for (const roleId of Object.keys(matrix)) {
    const row = matrix[roleId];
    const sym = row?.[service.id];
    if (sym === 'd' || sym === 'o') return true;
  }
  return false;
}

/**
 * value 维度：scenarios 任一卡 steps 包含此服务。
 *
 * 简化策略（task_006_01 设计）：
 *   scenarios.json 的 steps[].action 既包含中文名（"API 网关" / "爬虫中台"），
 *   也包含英文名（"Tag Sense" / "Auth Center" / "Data Service"）；
 *   做精细匹配需同时扫 name_zh + name_en + 模糊 id，复杂度高且收益有限。
 *   按 task_006_01 决策：**4 张卡都标 available**，即任意服务都视为
 *   "在切面 3 有可关联的场景"——CEO 点过去不会看到"未涉及"的死链。
 */
function isInValue(_service: Service, _scs: Scenario[]): boolean {
  return true;
}

/**
 * domain 维度：服务在 domains.json 任一 serviceIds 中。
 * 通过 services.json 的 domain 字段反查：service.domain 命中的域包含 service.id。
 */
function isInDomain(service: Service, doms: DomainEntry[]): boolean {
  if (!service.domain) return false;
  const dom = doms.find((d) => d.id === service.domain);
  if (!dom) return false;
  return (dom.serviceIds ?? []).includes(service.id);
}

/**
 * arch 维度：服务在 architecture.ts LAYERS 任一 services 数组中。
 */
function isInArch(
  service: Service,
  layers: typeof LAYERS,
  sidePanel: ReadonlyArray<string>,
): boolean {
  for (const layer of layers) {
    if (layer.services.includes(service.id)) return true;
  }
  if (sidePanel.includes(service.id)) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────────
// 侧栏常量（与 architecture.ts 保持一致；本文件不依赖其 export 形式）
// ─────────────────────────────────────────────────────────────────

const SIDE_PANEL: ReadonlyArray<string> = [
  'auth-admin-console',
  'phone-control',
];

// ─────────────────────────────────────────────────────────────────
// 主入口：getCrossFacetLinks
// ─────────────────────────────────────────────────────────────────

/**
 * 给定一个 service，列出 5 个切面穿越链接的可用性。
 *
 * 输出顺序严格按 §2 中 5 切面顺序（chain → roles → value → domain → arch），
 * 便于 Drawer 渲染时与顶部 FacetTabBar 视觉一致。
 *
 * @param service 当前 Drawer 中选中的服务
 * @returns 5 条链接，available=false 的链接在 Drawer 内置灰 + 显示"未涉及"
 */
export function getCrossFacetLinks(service: Service): CrossFacetLink[] {
  const checks: Record<FacetKey, boolean> = {
    chain: isInChain(service, CHAIN),
    roles: isInRoles(service, rolesMatrix),
    value: isInValue(service, scenarios),
    domain: isInDomain(service, domains),
    arch: isInArch(service, LAYERS, SIDE_PANEL),
  };

  return FACET_ORDER.map((facet) => ({
    facet,
    label: FACET_LABELS[facet],
    available: checks[facet],
  }));
}
