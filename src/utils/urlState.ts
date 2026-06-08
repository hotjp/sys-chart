/**
 * urlState — 纯 URL 状态解析与序列化工具
 *
 * 与 DESIGN.md 9.2（URL 设计）+ 4.4（关键交互规则）保持一致：
 *   URL schema:  ?facet=<key>&service=<id>&level=0~4
 *
 * 这些函数没有 React 依赖，可在 Node 单测中直接 import 调用。
 * useServiceState hook（src/hooks/useServiceState.ts）内部消费这些函数。
 */

/** 切面（facet）合法值集合 —— 与 DESIGN.md 9.2 / §2 中 5 个切面对齐 */
export type FacetKey = 'chain' | 'roles' | 'value' | 'domain' | 'arch';

/** 下钻层级：0 = 未点击节点；1~4 = Drawer 内逐级展开 */
export type DrillLevel = 0 | 1 | 2 | 3 | 4;

const VALID_FACETS: ReadonlySet<string> = new Set<FacetKey>([
  'chain',
  'roles',
  'value',
  'domain',
  'arch',
]);

/**
 * 把任意输入夹紧到合法下钻层级 0~4。
 * 导出供单测直接验证 clamp 行为。
 */
export function clampLevel(input: number | null | undefined): DrillLevel {
  if (typeof input !== 'number' || Number.isNaN(input)) return 0;
  if (input <= 0) return 0;
  if (input >= 4) return 4;
  return Math.floor(input) as DrillLevel;
}

/**
 * URL 状态结构（与 hook 内部 state 形状一一对应）。
 */
export interface UrlState {
  service: string | null;
  level: DrillLevel;
  facet: FacetKey;
}

/**
 * 解析当前 URL 查询串，返回 { service, level, facet }。
 * - service: 不存在或为空时为 null
 * - level:   缺失或非法时为 0（首屏未点节点）
 * - facet:   缺失或非法时回退为 'chain'（默认入口）
 */
export function readFromUrl(search: string): UrlState {
  const params = new URLSearchParams(search);
  const rawService = params.get('service');
  const service = rawService && rawService.trim() ? rawService.trim() : null;

  const levelRaw = params.get('level');
  const levelParsed = levelRaw !== null ? Number.parseInt(levelRaw, 10) : NaN;
  const level = clampLevel(levelParsed);

  const facetRaw = params.get('facet');
  const facet: FacetKey = VALID_FACETS.has(facetRaw ?? '')
    ? (facetRaw as FacetKey)
    : 'chain';

  return { service, level, facet };
}

/**
 * 把状态写回 URL，使用 history.replaceState 不污染 history stack。
 * 三个参数任意为 null/undefined 或 0 时，对应 key 会从 URL 中移除。
 *
 * 返回最终写入的 query string（不包含前导 `?`），便于单测断言。
 * 在浏览器环境外（typeof window === 'undefined'）返回空串。
 */
export function writeToUrl(next: UrlState): string {
  if (typeof window === 'undefined') return '';

  const params = new URLSearchParams(window.location.search);

  // service：有值才写，没值或 level=0 时清空
  if (next.service && next.level > 0) {
    params.set('service', next.service);
  } else {
    params.delete('service');
  }

  // level：>0 才写到 URL（首屏未点节点不带 level 参数）
  if (next.level > 0) {
    params.set('level', String(next.level));
  } else {
    params.delete('level');
  }

  // facet：始终写出当前切面（默认 chain 也写出，便于分享）
  if (next.facet && next.facet !== 'chain') {
    params.set('facet', next.facet);
  } else {
    params.delete('facet');
  }

  const query = params.toString();
  const newUrl =
    window.location.pathname + (query ? `?${query}` : '') + window.location.hash;

  window.history.replaceState(window.history.state, '', newUrl);
  return query;
}
