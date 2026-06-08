# Web桥检查 #1：首屏 7 段数据流图渲染
日期：2026-06-08
截图：.long-run-agent/webbridge/screenshots/01-home.png（含 `01-home-clean.png` 为无 onboarding 引导蒙层的版本）

## 工具
- Dev server: `npx vite --port 5180`
- 浏览器自动化：kimi-webbridge 守护进程启动但浏览器扩展未连接 (`extension_connected: false`)，改用项目自带 Playwright（`@playwright/test@1.60.0` + chromium 1223）完成同样目的的导航 / 截图 / DOM 探针
- 视口：1440×900，截 `fullPage: false`（首屏）
- 验证脚本：`.long-run-agent/webbridge/verify-home.mjs`（完整 7 段 + 金框 + 客户方块校验）

## 验证结果
- [x] 7 段 `[data-stage="1"]` ~ `[data-stage="7"]` 全部可见（DOM 中 7 个，bounding box 全部 `visible:true`）
- [x] 阶段 5 标签感知服务卡：border-color `rgb(212, 175, 55)` = `#D4AF37` 金色，class 含 `border-concept-gold bg-concept-gold-soft`（金边 + 浅金底）
- [x] 阶段 6 舆情运营平台服务卡：同金框样式 `rgb(212, 175, 55)` + `border-concept-gold`
- [x] 阶段 5 ↔ 阶段 6 之间金色业务概念连线：`[data-gold-concept="舆情判断"]` 存在，文字 `舆情判断 ★ 业务概念` 渲染
- [x] 阶段 7 客户终点：`[data-role="customer-exit-frame"]`（虚线浅灰"出口外"框）+ `[data-role="customer-exit-arrow"]`（向下箭头）均存在
- [x] 阶段 7 客户终端方块 `客户终端 / Customer / App · Web · 第三方` 渲染（bounding box in viewport）
- [x] 阶段 1 灰底：class 含 `bg-slate-100 border-dashed border-slate-300`（外部数据源视觉规格）
- [x] 顶部 WhyBanner 文字完整显示：「整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。…「舆情判断」= 阶段 5 + 阶段 6 两个金框环节，CEO 一眼可见。」
- [x] URL state 显示 `service=0 level=0 facet=chain theme=light`，无 JS 报错（`pageerror` / `console.error` 计数均为 0）

## DOM 探针原始数据
```json
{
  "stageCount": 7,
  "stageValues": ["1","2","3","4","5","6","7"],
  "cardStage5": { "borderColor": "rgb(212, 175, 55)", "className": "...border-[1.5px] border-concept-gold bg-concept-gold-soft..." },
  "cardStage6": { "borderColor": "rgb(212, 175, 55)", "className": "...border-[1.5px] border-concept-gold bg-concept-gold-soft..." },
  "cardStage7": { "borderColor": "rgb(71, 85, 105)", "className": "...border-domain-infra bg-white..." },
  "cardStage1": { "className": "...border-dashed border-slate-300 bg-slate-100..." },
  "hasGoldConnector": true,
  "hasCustomerFrame": true,
  "hasCustomerArrow": true,
  "hasBanner": true,
  "hasExternalCard": true
}
```

## 视觉确认（截图）
- `01-home.png`：首屏全图，CEO 4 步走 onboarding 蒙层在右下角（与首屏 7 段图位置不冲突）
- `01-home-clean.png`：跳过 onboarding 后截图，7 段链路完整无遮挡

## 发现问题
无。`DESIGN.md §3.1` 中"7 段横排 / 阶段 1 灰底 / 阶段 5+6 双金框 / 阶段 7 客户终点方块 + 出口箭头"四项视觉规格全部在 DOM 与视觉上得到验证。

## 结论
PASS
