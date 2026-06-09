import { useCallback, useEffect, useState } from 'react';
import {
  type FacetKey,
  type DrillLevel,
  type UrlState,
  clampLevel,
  readFromUrl,
  writeToUrl,
} from '../utils/urlState';

/**
 * 重新导出类型，方便消费方一处导入。
 */
export type { FacetKey, DrillLevel, UrlState };

/**
 * 同步 URL 查询串与 React 状态的轻量级 hook。
 *
 * URL schema（与 DESIGN.md 9.2 对齐）：
 *   ?facet=chain&service=tag-sense&level=2
 *
 * 关键规则（DESIGN.md 4.4）：
 * - 首屏未点节点：URL 不带 level
 * - setService(id) 自动 level=1
 * - 切面切换（setFacet）只换 facet 字段，**service + level 保留**
 *   → 切到「架构总览」时，标签感知仍高亮、L3 仍展开；Drawer 不重开
 * - 写入用 history.replaceState，避免污染 history stack
 * - 刷新页面 state 从 URL 还原
 */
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
  /** 切换切面；保留 service + level（核心不变式）。 */
  setFacet: (facet: FacetKey) => void;
}

export function useServiceState(): ServiceState {
  const [state, setState] = useState<UrlState>(() => readFromUrl(window.location.search));

  // 监听 popstate（用户按浏览器前进/后退）→ 重新解析 URL
  useEffect(() => {
    const onPop = () => {
      setState(readFromUrl(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 任何 state 变化都同步到 URL（兜底：处理 popstate 等绕过 setter 的场景）
  // 注意：setService/setLevel/setFacet 已内嵌同步 writeToUrl，避免 1 帧延迟
  useEffect(() => {
    writeToUrl(state);
  }, [state]);

  const setService = useCallback((id: string | null) => {
    setState((prev) => {
      const next: UrlState = id === null
        // 清空选中，回到首屏
        ? { ...prev, service: null, level: 0 as DrillLevel }
        // 选中新服务：level 从 0 升到 1
        : { ...prev, service: id, level: 1 as DrillLevel };
      // 同步写 URL：消除 useHighlightedService 的 1 帧延迟
      // （子 useEffect 在父 useEffect 之前跑，异步写会让子读不到新 service）
      // writeToUrl 是幂等的，setState updater 多次执行无副作用
      writeToUrl(next);
      return next;
    });
  }, []);

  const setLevel = useCallback((level: DrillLevel) => {
    setState((prev) => {
      const nextLevel: DrillLevel = clampLevel(level);
      // level 回到 0 且没有 service 时，回到纯首屏
      const finalLevel: DrillLevel =
        nextLevel === 0 && prev.service === null ? 0 : nextLevel;
      const next: UrlState = { ...prev, level: finalLevel };
      writeToUrl(next);
      return next;
    });
  }, []);

  // 核心不变式：setFacet 只换 facet，service + level 一并保留
  // → 切到 arch 时 tag-sense 仍高亮、L3 仍展开，Drawer 不重开
  const setFacet = useCallback((facet: FacetKey) => {
    setState((prev) => {
      const next = { ...prev, facet };
      writeToUrl(next);
      return next;
    });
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
