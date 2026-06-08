# Web桥问题跟踪表 (task_009_08)

> 收集自 `.long-run-agent/webbridge/01-home.md` ~ `09-perf.md`（9 份报告）的视觉/交互问题。
> 严重度规则：HIGH = 验收硬指标失败；MEDIUM = 影响阅读但不阻塞；LOW = 优化建议。

| 编号 | 报告 | 问题 | 严重度 | 状态 | 修复 commit | 验证 |
|------|------|------|:------:|:----:|-------------|------|
| I-01 | 05-dark-mode | body / 全局画布缺 dark 变体（已由 487f7e5 修） | HIGH | 已修 | 487f7e5 | 07i 截图确认 body = slate-900 |
| I-02 | 05-dark-mode | H1 标题白底白字（`text-slate-800` 在暗色下不可读） | MEDIUM | 已修 | 487f7e5 | App.tsx:95 已带 `dark:text-slate-100` |
| I-03 | 05-dark-mode | URL state 行 `text-slate-400` 暗色下过浅 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-04 | 06-onboarding | OnboardingCard 浮卡 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08d |
| I-05 | 06-onboarding | OnboardingCard "跳过" 按钮 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08d |
| I-06 | 06-onboarding | OnboardingCard 标题/正文 `text-slate-800` 暗色下偏暗 | LOW | 待修 | (本任务) | 回归截图 08d |
| I-07 | 02-drawer-drill | Drawer 顶栏 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08f |
| I-08 | 02-drawer-drill | Drawer 入口按钮组 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08f |
| I-09 | 02-drawer-drill | Drawer L2 关系节点卡 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08f |
| I-10 | 02-drawer-drill | Drawer CrossFacetChip `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08f |
| I-11 | 02-drawer-drill | Drawer 收起 L2 按钮 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08f |
| I-12 | 05-dark-mode | WhyBanner text-slate-800 + 浅色底暗色下不协调 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-13 | 05-dark-mode | FacetTabBar 非激活 Tab `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-14 | 05-dark-mode | App.tsx value-facet 空状态 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08d |
| I-15 | 05-dark-mode | App.tsx "切面 N · 建设中" `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-16 | 05-dark-mode | ServiceCard 节点卡 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08b |
| I-17 | 05-dark-mode | FutureEfficiencyCard `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08b |
| I-18 | 05-dark-mode | DataFlowChain 顶部 banner `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08a |
| I-19 | 05-dark-mode | ChainBreadcrumb `bg-slate-100` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08f |
| I-20 | 05-dark-mode | GlobalSearch 触发按钮 `bg-white/90` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-21 | 05-dark-mode | GlobalSearch 浮层 `bg-white` 无 dark 变体 | MEDIUM | 待修 | (本任务) | 回归截图 08b |
| I-22 | 05-dark-mode | RoleServiceMatrix 列头 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08b |
| I-23 | 05-dark-mode | DomainMap 域块 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08b |
| I-24 | 05-dark-mode | MermaidLayeredGraph 节点 `bg-white` 无 dark 变体 | LOW | 待修 | (本任务) | 回归截图 08b |

## 总结

- HIGH 严重度：1 项（已修）
- MEDIUM 严重度：15 项
- LOW 严重度：8 项
- 已 deferred / skip：报告 02/03/04/07/09 无遗留问题；I-29 "首次 setFacet(chain) 是 noop" 为纯小优化（DEFER）。

## 修复策略

采用通用模式（不修改 `tailwind.config.js` 与 `src/index.css` 主体）：
- 表面 `bg-white` → `bg-white dark:bg-slate-800`
- 主文 `text-slate-800` → `text-slate-800 dark:text-slate-100`
- 边框 `border-slate-200` → `border-slate-200 dark:border-slate-700`
- 次要灰 `text-slate-400/500` 在暗色下应保留，不动
- 金 / 蓝 / 灰 tone（WhyBanner）的浅色底在暗色下需切换为对应 dark tone 变体
