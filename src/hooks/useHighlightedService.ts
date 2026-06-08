/**
 * useHighlightedService — 跨切面节点高亮 hook（task_006_02 / DESIGN.md §9.1）
 *
 * 核心职责：把 URL 中的 `?service=<id>` 解析成"当前应被高亮的服务 id"，
 * 供各切面组件（DataFlowChain / RoleServiceMatrix / DomainMap / MermaidLayeredGraph）
 * 在渲染时给对应服务节点加 `ring-2 ring-concept-gold` 金边。
 *
 * 为什么是 hook、而不是把 service prop 一路从 App 透传到 4 个组件：
 *   - App.tsx 的 prop 列表已经很重（onSelectService × 4），再叠 highlightedId
 *     会让 Facet 切换的"不动 App"约束变脆；
 *   - 每个切面组件只要"自己读 URL"就能独立工作，符合"切面自包含"原则；
 *   - 复用 useServiceState 会带来双订阅（setService 调用两次），不如直接读 URL。
 *
 * 与 useServiceState 的同步保证：
 *   - useServiceState 用 useEffect 写 URL（render 后才落盘），
 *     所以"setService → 下一次 render"之间会有一帧的延迟。
 *   - 本 hook 用 useEffect（无依赖）每次 render 后都重读一次 URL，
 *     触发自身一次 re-render 把 highlight 同步到位；
 *     对人眼是 1 帧延迟（~16ms），不可感知。
 *   - popstate 监听器处理浏览器前进/后退。
 *
 * 不写 state mutation、不依赖 useServiceState、不修改 URL —— 纯只读。
 */

import { useEffect, useState } from 'react';

/** 选区 service 在 URL 中的 query key，与 useServiceState / urlState 保持一致 */
const SERVICE_KEY = 'service';

/**
 * 从当前 window.location.search 解析出 service id。
 * 浏览器外（SSR / 单测）安全返回 null。
 */
function readServiceFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get(SERVICE_KEY);
  return raw && raw.trim() ? raw.trim() : null;
}

/** hook 返回值形状 —— 与 DESIGN.md §9.1「节点高亮保留」契约对齐 */
export interface HighlightedService {
  /** 当前应被金边高亮的服务 id；未选中时为 null。 */
  highlightedId: string | null;
}

/**
 * 跨切面节点高亮 hook。
 *
 * 用法：
 *   const { highlightedId } = useHighlightedService();
 *   <ServiceCard ... className={highlightedId === svc.id ? 'ring-2 ring-concept-gold' : ''} />
 *
 * 关键不变式（DESIGN.md §9.1）：
 *   - 切面切换时 URL 的 `?service=` 保留 → 新切面里该 id 服务仍高亮
 *   - Drawer 不自动重开（由父级 App 的 `service && <Drawer />` 条件渲染保证）
 */
export function useHighlightedService(): HighlightedService {
  // 初始值：mount 时同步读一次（首屏 / 刷新还原）
  const [highlightedId, setHighlightedId] = useState<string | null>(() =>
    readServiceFromUrl(),
  );

  // 每次 render 后都重读 URL，弥补 useServiceState 写 URL 走 useEffect 的 1 帧延迟
  // （setService 触发父组件 re-render → 本 hook 读 URL → 仍是旧值；
  //   useEffect 跑完 → 再次 re-render → 这次读到新值）
  useEffect(() => {
    const next = readServiceFromUrl();
    setHighlightedId((prev) => (prev === next ? prev : next));
  });

  // popstate：用户按浏览器前进/后退时同步
  useEffect(() => {
    const onPop = () => {
      const next = readServiceFromUrl();
      setHighlightedId((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return { highlightedId };
}

export default useHighlightedService;
