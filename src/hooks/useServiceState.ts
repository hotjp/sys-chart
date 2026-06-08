import { useCallback, useEffect, useState } from 'react';

/**
 * 切面（facet）合法值集合。
 * 与 DESIGN.md 9.2 中规定的 5 个切面对齐。
 */
export type FacetKey = 'chain' | 'roles' | 'value' | 'domain' | 'arch';

/** 下钻层级：0 = 未点击节点；1~4 = Drawer 内逐级展开。 */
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
 */
function clampLevel(input: number | null | undefined): DrillLevel {
  if (typeof input !== 'number' || Number.isNaN(input)) return 0;
  if (input <= 0) return 0;
  if (input >= 4) return 4;
  return Math.floor(input) as DrillLevel;
}

/**
 * 解析当前 URL 查询串，返回 { service, level, facet }。
 * - service: 不存在或为空时为 null
 * - level:   缺失或非法时为 0（首屏未点节点）
 * - facet:   缺失或非法时回退为 'chain'（默认入口）
 */
function readFromUrl(search: string): {
  service: string | null;
  level: DrillLevel;
  facet: FacetKey;
} {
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
 */
function writeToUrl(next: {
  service: string | null;
  level: DrillLevel;
  facet: FacetKey;
}): void {
  if (typeof window === 'undefined') return;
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
}

export interface ServiceState {
  /** 当前选中的服务 id；未选中时为 null。 */
  service: string | null;
  /** 当前下钻层级 0~4；0 表示未点击节点（首屏默认）。 */
  level: DrillLevel;
  /** 当前切面（默认 chain）。 */
  facet: FacetKey;

  /** 选中一个服务，level 从 0 升到 1。 */
  setService: (id: string | null) => void;
  /** 直接设置 level（Drawer 内展开/收起 L1~L4 时调用）。 */
  setLevel: (level: DrillLevel) => void;
  /** 切换切面；保留 service + level。 */
  setFacet: (facet: FacetKey) => void;
}

/**
 * 同步 URL 查询串与 React 状态的轻量级 hook。
 *
 * URL schema（与 DESIGN.md 9.2 对齐）：
 *   ?facet=chain&service=tag-sense&level=2
 *
 * 关键规则（DESIGN.md 4.4）：
 * - 首屏未点节点：URL 不带 level
 * - setService(id) 自动 level=1
 * - 写入用 history.replaceState，避免污染 history stack
 * - 刷新页面 state 从 URL 还原
 */
export function useServiceState(): ServiceState {
  const [state, setState] = useState(() => readFromUrl(window.location.search));

  // 监听 popstate（用户按浏览器前进/后退）→ 重新解析 URL
  useEffect(() => {
    const onPop = () => {
      setState(readFromUrl(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 任何 state 变化都同步到 URL
  useEffect(() => {
    writeToUrl(state);
  }, [state]);

  const setService = useCallback((id: string | null) => {
    setState((prev) => {
      if (id === null) {
        // 清空选中，回到首屏
        return { ...prev, service: null, level: 0 };
      }
      // 选中新服务：level 从 0 升到 1
      return { ...prev, service: id, level: 1 as DrillLevel };
    });
  }, []);

  const setLevel = useCallback((level: DrillLevel) => {
    setState((prev) => {
      const nextLevel = clampLevel(level);
      // level 回到 0 且没有 service 时，回到纯首屏
      if (nextLevel === 0 && prev.service === null) {
        return { ...prev, level: 0 };
      }
      return { ...prev, level: nextLevel };
    });
  }, []);

  const setFacet = useCallback((facet: FacetKey) => {
    setState((prev) => ({ ...prev, facet }));
  }, []);

  return {
    service: state.service,
    level: state.level,
    facet: state.facet,
    setService,
    setLevel,
    setFacet,
  };
}
