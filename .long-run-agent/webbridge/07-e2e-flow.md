# Web桥检查 #7：CEO 关键路径端到端可用性测试

日期：2026-06-08
截图：`.long-run-agent/webbridge/screenshots/07a-home.png` ~ `07i-dark-chain.png`（共 9 张）

## 验证环境

- dev server: `npx vite --port 5186 --strictPort`（进程已结束）
- 浏览器自动化：项目自带 Playwright（`@playwright/test@1.60.0` + chromium 1223）
- 视口：1440×900，`fullPage: false`（首屏）
- 验证脚本：`.long-run-agent/webbridge/verify-e2e.mjs`

## 验证路径（DESIGN.md §3.1 / §9.1 / §9.2）

```
进 chain → 看 7 段 → 点 tag-sense → 展开 L3
   → 切 arch 看 tag-sense 高亮（跨切面保留）
   → 切回 chain → Drawer 仍打开、L3 仍展开
   → 关 Drawer → 回到首屏
   → 顺带重测 dark mode（验证 487f7e5 修复）
```

## 操作序列 + URL 状态表

| # | 操作 | URL search | 截图 | 关键 DOM 断言 |
|---|------|-----------|------|---------------|
| 1 | 首屏访问 `http://localhost:5186/` | `""`（无 params） | `07a-home.png` | `[data-stage]` count=7；`[data-facet="chain"][aria-selected="true"]` |
| 2 | 链 7 段完全渲染 | `""` | `07b-7-stages.png` | 7 个 stage bounding box 全部 inViewport（top=410, height=322） |
| 3 | 点击 tag-sense 服务卡 | `?service=tag-sense&level=1` | `07c-click-tag-sense.png` | `aside[data-service-id="tag-sense"]` present；`[data-level="1"]` l1Visible=true |
| 4 | Drawer L1 业务视图 | `?service=tag-sense&level=1` | `07d-drawer-l1.png` | URL 维持；Drawer 顶部面包屑「切面1数据流转 · 阶段5 标签化 / 标签感知 / L1 业务」 |
| 5 | 点击 L3 入口（"看技术细节"） | `?service=tag-sense&level=3` | `07e-drawer-l3.png` | `[data-level="2"]` + `[data-level="3"]` 全部 visible；URL 含 level=3 |
| 6 | 切换到 arch 切面 | `?service=tag-sense&level=3&facet=arch` | `07f-switch-arch.png` | `[data-highlighted="true"]` count=1；tag-sense 节点 class 包含 `ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold` |
| 7 | 切回 chain 切面 | `?service=tag-sense&level=3` | `07g-switch-back-chain.png` | Drawer 仍 present；`[data-level="3"]` l3StillVisible=true；chain 视图下 tag-sense ServiceCard 仍 `[data-highlighted="true"]` |
| 8 | 点击关闭 Drawer | `""` | `07h-close-drawer.png` | `aside[data-service-id="tag-sense"]` removed；URL params 全部清空（service=null, level=0） |
| 9 | 切到 dark 模式（重测 487f7e5） | `?theme=dark`（实际由 localStorage 持久） | `07i-dark-chain.png` | `<html class="dark">`；`getComputedStyle(body).backgroundColor = "rgb(15, 23, 42)"` = slate-900 ✓ |

## URL 状态保留（useServiceState 不变式）

| 切面切换 | service 保留 | level 保留 | 与 DESIGN.md §9.2 一致 |
|----------|-------------|-----------|---------------------|
| chain → arch | tag-sense ✓ | 3 ✓ | ✓（`?service=tag-sense&level=3&facet=arch`） |
| arch → chain | tag-sense ✓ | 3 ✓ | ✓（`?service=tag-sense&level=3`，`facet` 因默认 chain 不写入 URL） |

**关键不变式全部满足**：
- `setService(id)` 自动 `level=1`（step 3：`level=1`）
- `setLevel(3)` 后保留 service（step 5：`service=tag-sense&level=3`）
- `setFacet('arch')` 只换 facet，service+level 不动（step 6）
- 关闭 Drawer = `setService(null)`，service=null, level=0，URL params 全清（step 8）

## 跨切面高亮（task_006_02 行为复核）

- chain 切面下：tag-sense ServiceCard 有 `[data-highlighted="true"]` + 视觉金边外环
- arch 切面下：tag-sense 节点（`[data-arch-service="tag-sense"]`）同样 `[data-highlighted="true"]` + class 含 `ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold`
- 整页高亮元素总数 = 1（不会出现"全页高亮"或"无高亮"的退化情况）

## 暗色模式重测（commit 487f7e5 修复后）

| 项 | 修复前（task_009_05） | 修复后（本次） |
|----|----------------------|----------------|
| `<html class="dark">` 切换 | ✓ 正常 | ✓ 正常 |
| `body` computed `background-color` | `rgb(248, 250, 252)` 浅色 | **`rgb(15, 23, 42)` slate-900** ✓ |
| chain 切面主体背景 | 大块白底残留 | 全站深色 |
| 顶部 H1 + URL state 行 | 浅色不可读 | 深底浅字可读 |
| 7 段链卡片 | 浅底深字，文字偏暗 | 深底浅字，stage 5/6 金框仍在（视觉锚点保留） |

**07i-dark-chain.png 视觉确认**：
- 整个画布从顶到底深色（slate-900 底）
- 7 段阶段标签 `[1]`~`[7]` 浅色可读
- 阶段 5「标签感知」、阶段 6「舆情运营平台」金框 + 浅金底保持
- 数据形态行 + 阶段 1 外部数据源灰底（domain-infra）在暗色下也清晰
- 顶部右侧月亮图标（已切到暗色，点击回切亮色）

## DOM 探针原始数据

```json
{
  "step1": { "stageCount": 7, "facetActive": "chain", "search": "" },
  "step2": { "stages": [/* 7 个 stage 全部 inViewport=true */] },
  "step3": { "url": "?service=tag-sense&level=1", "drawer.present": true, "drawer.l1Visible": true },
  "step5": { "url": "?service=tag-sense&level=3", "levels.l2Visible": true, "levels.l3Visible": true },
  "step6": {
    "url": "?service=tag-sense&level=3&facet=arch",
    "highlight.totalHighlighted": 1,
    "highlight.archHighlightedCount": 1,
    "highlight.tagSenseHighlighted": true,
    "highlight.tagSenseClasses": "...ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold..."
  },
  "step7": { "url": "?service=tag-sense&level=3", "drawer.present": true, "drawer.l3StillVisible": true, "chainHighlight.tagSenseCardHighlighted": true },
  "step8": { "url": "", "drawer.present": false },
  "step9": { "htmlHasDark": true, "bodyBg": "rgb(15, 23, 42)" }
}
```

全程 `pageerror` + `console.error` 计数 = 0。

## 发现问题

无。

整条 CEO 关键路径（DESIGN.md §3.1 / §9.1）端到端跑通：
1. 7 段数据流图首屏渲染
2. tag-sense 服务卡可点击 → Drawer L1 业务视图
3. Drawer 5 级下钻（L1→L2→L3）按预期展开
4. 切到 arch 切面，tag-sense 跨切面高亮（task_006_02 行为）
5. 切回 chain，service + level 状态全保留，Drawer 不重开
6. 关闭 Drawer，URL 回到首屏
7. 暗色模式经 487f7e5 修复后已可用，body 背景从 `rgb(248,250,252)` 切换到 `rgb(15,23,42)`

## 结论

**PASS** — CEO 关键路径 9 个节点全部通过，URL 状态保留 / 跨切面高亮 / 暗色模式三个核心不变式在端到端流程中均得到验证。
