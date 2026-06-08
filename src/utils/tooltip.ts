/**
 * L0 悬停 tooltip 自动生成（DESIGN.md §4.2）
 *
 * 模板：「它把 {上游数据形态} 变成 {下游数据形态}」
 *   - 字段来源：chain 数组中相邻阶段的 dataState 拼接
 *   - 上游若是外部数据源（isExternal=true），统一用「外部平台」作 label
 *
 * 兜底：当服务没有明确上下游时（如 api-gateway 处于阶段 7，
 *       或 chain_stage 为 null 表示不在数据流上），
 *       用「它负责 {role_in_midplatform}」。
 *
 * 命名风格严格按业务话术，不出现工程师黑话（DESIGN.md 附录 B）。
 */

import type { Service } from '../components/ServiceCard';
import type { ChainStage } from '../data/chain';

/** 拓展 Service：tooltip 需要访问 role_in_midplatform 兜底文本 */
export type ServiceWithRole = Service & {
  role_in_midplatform?: string;
};

/**
 * 生成 L0 悬停 tooltip 文本。
 *
 * @param service   当前服务（含 chain_stage / role_in_midplatform）
 * @param chain     7 段链路定义（按 stage 1→7 顺序）
 * @param _services 全部服务列表（保留参数，便于后续扩展；
 *                  当前实现不依赖它，前缀下划线表达「故意未用」）
 * @returns 一句话 tooltip 文案（不出现工程师黑话）
 */
export function buildTooltip(
  service: ServiceWithRole,
  chain: ChainStage[],
  _services: ServiceWithRole[],
): string {
  // ─── 兜底分支 1：服务不在数据流上（chain_stage 为 null）────────
  // 典型：鉴权中心、鉴权管理后台、手机控制
  if (service.chain_stage == null) {
    return `它负责 ${service.role_in_midplatform ?? service.name_zh}`;
  }

  // 链路已按 stage 升序排列，直接索引定位即可
  const currentIdx = chain.findIndex((s) => s.stage === service.chain_stage);

  // ─── 兜底分支 2：chain 数据缺失（理论不会发生，留作防御）──
  if (currentIdx < 0) {
    return `它负责 ${service.role_in_midplatform ?? service.name_zh}`;
  }

  const upstream = chain[currentIdx - 1];
  const downstream = chain[currentIdx + 1];

  // ─── 兜底分支 3：缺少上下游任一（api-gateway 在阶段 7 无下游）──
  if (!upstream || !downstream) {
    return `它负责 ${service.role_in_midplatform ?? service.name_zh}`;
  }

  // 上游是外部数据源 → 用业务话术「外部平台」替代 dataState
  const upstreamLabel = upstream.isExternal ? '外部平台' : upstream.dataState;
  const downstreamLabel = downstream.dataState;

  return `它把 ${upstreamLabel} 变成 ${downstreamLabel}`;
}
