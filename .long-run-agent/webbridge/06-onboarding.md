# Web桥检查 #6：CEO 4 步走首屏引导
日期：2026-06-08
截图：`.long-run-agent/webbridge/screenshots/06a-onboard-step1.png` ~ `06f-reload-no-card.png`（共 6 张）
视口：1440×900（first-screen 截图，`fullPage: false`）

## 工具
- Dev server：`npx vite --port 5185 --strictPort`（PID 20210，结束后已 kill）
- 浏览器自动化：项目自带的 `@playwright/test@1.60.0` + chromium 1223
- 验证脚本：`.long-run-agent/webbridge/verify-onboarding.mjs`

## 数据来源
- `src/components/OnboardingCard.tsx` —— 浮卡主体
  - `data-onboarding-card="true"` 根元素（fixed right-6 bottom-6, w-280）
  - `data-onboarding-start="true"` "开始"按钮（4 步串场入口）
  - `data-onboarding-skip="true"` "跳过"按钮
  - `data-onboarding-close="true"` 顶部 "×" 按钮
  - `data-onboarding-step="<facet>"` 4 步 li（chain / roles / value / domain）
- `src/App.tsx:60-63, 224-229` —— 父级 useState + useEffect 读取 `localStorage.sys_chart_onboarded`
- `DESIGN.md:777-798` 附录 C —— 4 步走路径定义（业务链 → 角色 → 提效 → 域/架构）

## 串场时序（实测）

点击"开始" → 内部 4 个 setTimeout + 末尾 dismiss：
| 时刻（点击后） | setFacet | 行为 |
|---------------|----------|------|
| 900 ms | chain | 默认已是 chain，等价 noop |
| 1800 ms | roles | 切面 2 高亮 |
| 2700 ms | value | 切面 3 高亮 |
| 3600 ms | domain | 切面 4 高亮（最后一步） |
| 4200 ms | — | 自动 `dismiss()`：写 localStorage + 通知父级卸载 |

## 验证结果
- [x] 06a 清 localStorage 后 reload → 浮卡 `[data-onboarding-card="true"]` 出现（bounding box x=1136 y=562 w=280 h=314，固定在视口右下）
- [x] 06a 4 步列表渲染：`chain / roles / value / domain`（DOM 中 4 个 `data-onboarding-step`，顺序与 DESIGN.md 附录 C 一致）
- [x] 06a 三个操作按钮齐备："开始" / "跳过" / "×" 全部存在
- [x] 06a 浮卡初始状态对应切面 = `chain`（默认；顶部 FacetTabBar 选中态正确）
- [x] 06b 点击"开始" + 1.8s → 切面切到 `roles`（步骤 2 "看多角色场景"）
- [x] 06c 再 + 0.9s → 切面切到 `value`（步骤 3 "看未来提效"），浮卡仍可见
- [x] 06d 再 + 0.9s → 切面切到 `domain`（步骤 4 "看业务域"，最后一步），浮卡仍可见
- [x] 06e 等待自动关闭后 → 浮卡消失，`localStorage.sys_chart_onboarded = "1"`，URL 同步为 `?facet=domain`
- [x] 06f 刷新页面后 → 浮卡**不再**出现（`isOnboarded()` 读 localStorage 返回 true），localStorage 标记仍为 "1"
- [x] URL state 同步：4 步串场过程中 `?facet=` 参数随每次 setFacet 同步更新
- [x] 无 JS 报错（`pageerror` / `console.error` 计数均为 0）

## DOM 探针原始数据（06a 初始状态）
```json
{
  "onboardedFlag": null,
  "cardVisible": true,
  "cardRect": { "x": 1136, "y": 562, "w": 280, "h": 314, "right": 1416, "bottom": 876 },
  "steps": [
    { "facet": "chain", "text": "1看数据流转我最熟悉的就是这条业务链" },
    { "facet": "roles", "text": "2看多角色场景不同人在这里各取所需" },
    { "facet": "value", "text": "3看未来提效搭好之后能省这么多事" },
    { "facet": "domain", "text": "4看业务域团队怎么组织、各管一摊" }
  ],
  "hasStartBtn": true,
  "hasSkipBtn": true,
  "hasCloseBtn": true,
  "startLabel": "开始",
  "skipLabel": "跳过",
  "activeFacet": "chain",
  "url": "http://localhost:5185/"
}
```

## 视觉确认（截图）
- `06a-onboard-step1.png`：首屏完整，浮卡在右下角清晰可见，"CEO 4 步走"标题 + 4 步列表 + "开始 / 跳过"双按钮均渲染正常
- `06b-onboard-step2.png`：浮卡仍在，FacetTabBar 高亮切到 "切面 2 · 多角色多场景"
- `06c-onboard-step3.png`：切到 "切面 3 · 未来提效场景"
- `06d-onboard-step4.png`：切到 "切面 4 · 业务域划分"（浮卡仍在，最后一步展示中）
- `06e-after-close.png`：自动关闭后，浮卡消失，URL 仍保持 `?facet=domain`（业务停在最后一步）
- `06f-reload-no-card.png`：刷新页面后，浮卡不再出现（持久化生效），URL 仍为 `?facet=domain`

## 与 DESIGN.md 附录 C 的口径核对
| DESIGN.md 描述 | 实际实现 | 一致性 |
|----------------|---------|--------|
| 4 步顺序：业务链 → 角色 → 提效 → 域/架构 | `chain → roles → value → domain` | 一致 |
| 步骤 1 文案"我最熟悉的就是这条业务链" | `caption: "我最熟悉的就是这条业务链"` | 一致 |
| 步骤 2 文案"不同人在这里各取所需" | `caption: "不同人在这里各取所需"` | 一致 |
| 步骤 3 文案"搭好之后能省这么多事" | `caption: "搭好之后能省这么多事"` | 一致 |
| 步骤 4 文案"团队怎么组织" | `caption: "团队怎么组织、各管一摊"` | 一致（"各管一摊"为细节补充） |
| 浮卡定位：右侧悬浮 | `fixed right-6 bottom-6 w-[280px]` | 一致 |
| 关闭后不重现 | `localStorage.sys_chart_onboarded = "1"` | 一致 |

## 发现问题

### 次要观察（非阻塞）
1. **暗色模式下浮卡仍是白底**：`OnboardingCard.tsx:157` 写死 `bg-white shadow-node`，无 `dark:bg-slate-800` 变体。鉴于浮卡内文是 `text-slate-800` 深色字，浮卡自身可读性不受影响（白底深字）。但与 `05-dark-mode.md` 报告中的"全站大块白底"问题同源 —— 浮卡会作为白底块在暗色画布上"亮起"。**本任务范围（CEO 4 步走）不受影响**，仅作记录。
2. **首次 setFacet(chain) 是 noop**：handleStart 链中第一步是 `setFacet('chain')`，但 `chain` 已经是默认切面，等价无效切换。从产品体验角度不影响（用户视觉上无跳变），从代码角度可优化为"如果当前就是 chain 则跳过本次 setFacet"，**纯小优化，不影响验收**。

## 结论
**PASS** —— CEO 4 步走首屏 onboarding 浮卡按 `DESIGN.md 附录 C` 设计实现：4 步列表、开始/跳过/× 三种关闭入口、自动串场时序、localStorage 持久化均符合设计；首屏出现、自动串场 4 步、关闭后不重现三条核心需求全部满足，验收标准「4 张引导截图 + 关闭后无引导截图」达成。
