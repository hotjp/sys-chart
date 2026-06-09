/**
 * FacetTabBar — 顶部 5 切面 Tab 导航
 *
 * 与 DESIGN.md §2、§9.2、§11.2 保持一致：
 *   - 5 个 Tab 按 CEO 认知路径排列（业务链 → 角色 → 价值 → 域 → 架构）
 *   - 当前 facet 用底色（深色 slate-800）+ 底部金色下划线（2px）双重视觉锚点高亮
 *   - 点击调用 setFacet(key) → URL ?facet= 同步
 *   - 切面切换时保留 service + level（由 useServiceState 内部处理）
 *
 * 受控组件：从 useServiceState 接收 facet / setFacet，不自管状态。
 * 默认 facet = 'chain'（useServiceState 内部已处理）。
 */

import type { FacetKey } from '../hooks/useServiceState';

interface FacetTabBarProps {
  /** 当前切面（受控） */
  facet: FacetKey;
  /** 切面切换回调（受控） */
  setFacet: (facet: FacetKey) => void;
}

/**
 * 5 切面静态定义：顺序与 DESIGN.md §2 / §11.2 完全一致。
 *
 * - chain  数据流转
 * - roles  多角色多场景
 * - value  未来提效场景
 * - domain 业务域划分
 * - arch   架构总览
 *
 * 每个 Tab 带有一句话副标题（hover 提示 / 屏读友好），来源是 §2 表格中
 * "回答的问题"列的浓缩版。
 */
const FACETS: ReadonlyArray<{
  key: FacetKey;
  label: string;
  hint: string;
}> = [
  { key: 'chain', label: '数据流转', hint: '数据从爬到客户，怎么走的？' },
  { key: 'roles', label: '多角色多场景', hint: '一套平台服务几类人？' },
  { key: 'value', label: '未来提效场景', hint: '搭好之后能省多少事？' },
  { key: 'domain', label: '业务域划分', hint: '9 个服务怎么组织？' },
  { key: 'arch', label: '架构总览', hint: '技术是怎么分层的？' },
];

export function FacetTabBar({ facet, setFacet }: FacetTabBarProps) {
  return (
    <nav
      role="tablist"
      aria-label="5 切面 Tab 导航"
      className="mb-6 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700"
    >
      {FACETS.map((f) => {
        const isActive = facet === f.key;
        return (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`facet-panel-${f.key}`}
            data-facet={f.key}
            data-testid={`facet-tab-${f.key}`}
            onClick={() => setFacet(f.key)}
            title={f.hint}
            className={[
              'relative px-4 py-2.5 text-sm font-medium rounded-t-md transition-colors',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
              'dark:focus-visible:ring-offset-slate-900',
              isActive
                ? 'bg-slate-800 text-white dark:bg-slate-700'
                : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100',
            ].join(' ')}
          >
            <span className="flex items-center gap-2">
              {/* G2 修复：阶段编号做方块徽章，与名称主体区分 */}
              <span
                className={[
                  'inline-flex items-center justify-center rounded text-[10px] font-bold leading-none px-1.5 py-0.5',
                  isActive
                    ? 'bg-amber-400 text-slate-900'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
                ].join(' ')}
              >
                {FACETS.findIndex((x) => x.key === f.key) + 1}
              </span>
              <span>{f.label}</span>
            </span>

            {/* G1 修复：底部金色下划线在深色底上看不见 —— 改用更亮的 amber-300 + 2px */}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-2 right-2 -bottom-[2px] h-[2px] rounded-full"
                style={{ backgroundColor: '#FCD34D' }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export default FacetTabBar;
