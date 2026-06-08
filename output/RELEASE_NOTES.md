# sys-chart V1.0 — 发布说明

**发布日期**：2026-06-08
**面向用户**：管理层 / 产品 / 运营（非研发同事）
**目标**：把 9 个中台业务服务讲清楚——从最熟悉的业务链开始，看你愿意看多深

---

## 1. 一句话价值

> **CEO 视角看中台 7 段数据流转，按 5 个切面自由切换，每段都能 5 级下钻**——从"业务是什么"一直下到"技术怎么实现"，中途随时能停。

整个中台就干一件事：**让数据从中游走到下游时，变得越来越值钱**。
"舆情判断" = 阶段 5（标签化）+ 阶段 6（业务应用）两个金框环节，CEO 一眼可见。

---

## 2. 5 切面一览

5 个切面按"从熟悉到陌生"排序，默认进入第一个。CEO 完全可以只看 1+3 就完成对中台的核心理解。

| # | 切面 | 回答的问题 | 距离 CEO 心智 |
|---|------|-----------|---------------|
| 1 | **数据流转** ⭐ 默认 | 数据从爬到客户，怎么走的？ | 最近 |
| 2 | **多角色多场景** | 一套平台服务几类人？ | 近 |
| 3 | **未来提效场景** | 搭好之后能省多少事？ | 中 |
| 4 | **业务域划分** | 9 个服务怎么组织？ | 中 |
| 5 | **架构总览** | 技术是怎么分层的？ | 远 |

切面之间通过顶部 Tab 自由切换，URL 自动同步（`?facet=chain|roles|value|domain|arch`），
切面切换时**保留**当前正在查看的服务 + 下钻深度（`?service=xxx&level=0~4`）。

---

## 3. 9 服务总览

| 服务 | 中文 | 链路阶段 | 业务域 | 是否舆情判断核心 |
|------|------|---------|--------|:---------------:|
| crawler-platform | 爬虫中台 | 2 采集 | 数据采集 | — |
| public-opinion-scheduler | 舆情调度 | 3 调度 | 数据采集 | — |
| data-service | 数据服务 | 4 标准化 | 数据资产 | — |
| **tag-sense** | **标签感知** | **5 标签化** | **数据资产** | **★ 金框** |
| **opinion-service** | **舆情运营平台** | **6 业务应用** | **业务应用** | **★ 金框** |
| api-gateway | API 网关 | 7 客户（出口） | 基础设施 | — |
| auth-center | 鉴权中心 | 全程伴随 | 基础设施 | — |
| auth-admin-console | 鉴权管理后台 | 全程伴随 | 平台管理 | — |
| phone-control | 手机控制 | 平行工具型（不在数据流中） | 业务应用 | — |

> 阶段 1 是**外部数据源**（微博/抖音/小红书/豆瓣），不属于中台服务，链路图上用灰色虚线方块显式标注。

---

## 4. V1 验收 9/9 通过

对照 `DESIGN.md` 第十四章 9 条验收标准，全部通过。

| 编号 | 验收项 | 状态 |
|------|--------|:----:|
| #1 | 7 段数据流图 + 舆情判断双金框 + 客户终点显式 | ✓ |
| #2 | 5 切面可自由切换 + 默认进入切面 1（数据流转） | ✓ |
| #3 | 点击任一服务弹出 Drawer + 默认显示 L1 业务信息 | ✓ |
| #4 | Drawer 内 L2 关系 / L3 技术 / L4 文档逐级展开 + URL 同步 level | ✓ |
| #5 | 切面切换时**保留** service + level 状态 | ✓ |
| #6 | 未来提效切面有 4 张「过去 vs 未来」对比卡 | ✓ |
| #7 | 全程不出现业务量级数字 | ✓ |
| #8 | 静态站点可直接 `npx serve output/` 运行 | ✓ |
| #9 | 修改 `docs/*.md` 后一键 `npm run build` 刷新 | ✓ |

**9/9 全部通过** — 详细证据见 `output/acceptance/v1-checklist.md`。

---

## 5. 性能指标

生产构建实测（`npm run build` → `npx vite preview`，3 次运行取稳态）：

| 指标 | 实测 | 目标 | 状态 |
|------|-----:|-----:|:----:|
| FCP（首字节内容渲染） | **44 ms** | < 2,500 ms | PASS（1.8% 预算） |
| **LCP**（最大内容渲染） | **44 ms** | < 2,500 ms | **PASS** |
| **TTI**（可交互时间） | **12.5 ms** | < 5,000 ms | **PASS** |
| JS gzipped | **72 KB** | < 500 KB | PASS（14% 预算） |
| 总传输 gzipped | 77 KB | — | — |
| 切面切换中位数 | 16~17 ms | < 100 ms | 远低于感知阈值 |
| HTTP / console 错误 | 0 | 0 | PASS |

**核心结论**：LCP / TTI / JS 三个核心目标以 < 15% 的预算达成——5 切面之间切换无可感知延迟。
当前体量（9 服务、5 切面、单页纯前端）根本不需要代码分割或懒加载优化。

> 备注：测试在无网络节流的 loopback 环境进行。真实 4G 弱网下数字会扩大 5~10 倍，仍有大量预算。
> 详细数据见 `.long-run-agent/webbridge/09-perf-data.json`（prod）+ `09-perf-data-dev.json`（dev 对照）。

---

## 6. Web 桥 9 项验证

V1 阶段使用 Playwright + Kimi WebBridge 做了 7 套端到端验证 + 1 套性能基准（编号 08 已合并到端到端流程，未单列）。

| # | 主题 | 结论 | 报告 |
|---|------|:----:|------|
| 01 | 首屏 7 段数据流图渲染 | PASS | `.long-run-agent/webbridge/01-home.md` |
| 02 | Drawer 5 级下钻交互（L1→L2→L3→L4） | PASS | `02-drawer-drill.md` |
| 03 | 5 切面 Tab 切换 + URL 状态 + 跨切面高亮 | PASS | `03-facet-switch.md` |
| 04 | 舆情判断双金框视觉（金 #D4AF37） | PASS | `04-gold-frame.md` |
| 05 | 暗色模式全站覆盖 | FIXED（487f7e5）→ PASS（07 重测） | `05-dark-mode.md` |
| 06 | CEO 4 步走首屏 onboarding 引导 | PASS | `06-onboarding.md` |
| 07 | 端到端可用性测试（CEO 关键路径 9 节点） | PASS（含暗色模式重测） | `07-e2e-flow.md` |
| 09 | 性能 / 资源加载优化（FCP/LCP/TTI/JS） | PASS | `09-perf.md` |

**8 项验证全部通过**（含 1 项已修复的暗色模式问题），全程无 JS 报错，无业务量级数字泄露。

---

## 7. 如何运行

### 7.1 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 启动可视化页面（Vite Dev Server，HMR 热更新）
npm run dev
# → 浏览器打开 http://localhost:5173

# 3. （可选）从 docs/ 重新解析服务数据
npm run parse
```

### 7.2 生产构建 + 部署

```bash
# 1. 构建
npm run build
# → 产物在 dist/ 目录（HTML + 1 个 JS + 1 个 CSS，共约 75 KB gzipped）

# 2. 部署（任意静态托管）
npx serve dist/                  # 本地预览
# 或
cp -r dist/ output/              # 与 DESIGN.md §14 验收第 8 条口径一致
npx serve output/                # 部署到静态站点
```

### 7.3 修改服务文档后刷新

```bash
# docs/ 下修改任意 *.md → 重新解析 → 重新构建
npm run parse && npm run build
# dev 模式下会自动 watch docs/ 并触发重跑
```

---

## 8. 文件清单

```
sys-chart/
├── docs/                           # 输入：9 篇中台业务服务设计文档（只读）
│   ├── architecture.md             # 整体架构规范
│   ├── GATEWAY_BEST_PRACTICES.md   # API Gateway 最佳实践
│   ├── auth-center.md              # 鉴权中心
│   ├── tag-sense.md                # 标签系统
│   ├── data-service.md             # 数据服务
│   ├── crawler-platform.md         # 爬虫中台
│   ├── opinion-service.md          # 舆情运营平台
│   ├── phone-control.md            # 手机控制
│   └── public_opinion_scheduler.md # 舆情调度
├── src/                            # 前端源码（React + Vite + Tailwind）
│   ├── data/                       # 结构化数据（services.json / chain.ts / ...）
│   ├── parser/                     # md → JSON 解析器
│   ├── components/                 # 可视化组件
│   ├── hooks/                      # useServiceState / useTheme
│   ├── utils/                      # urlState 等
│   └── App.tsx                     # 5 切面路由
├── e2e/                            # Playwright 端到端测试
│   └── ceo-flow.spec.ts            # CEO 关键路径 6 步
├── scripts/parse-docs.mjs          # 解析器入口（npm run parse）
├── dist/                           # 生产构建产物
├── output/                         # 部署产物（与 dist/ 同源）
│   ├── acceptance/
│   │   └── v1-checklist.md         # V1 验收 9 条对照
│   ├── RELEASE_NOTES.md            # 本文件
│   └── PROJECT_STATUS.md           # 项目状态快照
├── DESIGN.md                       # V3.0 详细设计文档
├── README.md                       # 用户面向的项目说明
└── package.json
```

**输入**：`docs/*.md`（9 篇，约 150 KB 真实设计文档）
**输出**：1 个 HTML + 1 个 CSS + 1 个 JS（gzip 后约 75 KB），无后端依赖。

---

## 9. 关键设计亮点（CEO 视角）

### 9.1 一眼可见的视觉锚点

- **阶段 5 + 阶段 6 双金框** = "舆情判断"业务概念（金色 #D4AF37 + 浅金底 #FEF3C7）
- **阶段 7 客户终点**用灰底显式方块 + 向下箭头，明确"中台到这里就出口了"
- **阶段 1 外部数据源**用灰色虚线，与"中台内部服务"明确区分

### 9.2 可停在任何一层

| 下钻级别 | 内容 | 适合谁 |
|---------|------|--------|
| L0 悬停 | 一句话介绍（数据形态 / 阶段名） | CEO 一瞥即走 |
| L1 业务 | 业务定位 / 接入价值 / 链路段 | **CEO 默认停留层** |
| L2 关系 | 上游 / 当前 / 下游 拓扑 | 业务负责人 |
| L3 技术 | 技术栈 / 关键流程 / 端口 | 技术负责人 |
| L4 文档 | 跳到 `docs/*.md` 原始文档 | 研发对照 |

### 9.3 不变式（可被任何 UI 修改复用）

- **URL = 状态真源**：`?facet=&service=&level=0~4` 完整描述当前视图，可分享、可刷新、可后退
- **切面切换只换 facet 字段**：service + level 状态全保留（核心不变式）
- **关闭 Drawer = `setService(null)`**：URL params 全部清空，回到首屏

### 9.4 没有业务量级数字

全程不出现"日活 / 流水 / 客户数 / RPS"等业务 KPI——只出现结构性数字
（阶段编号 1~7、5 切面、9 服务、版本号 v3.0、技术端口 8080/8081/8082）。
**这是 CEO 版本的核心纪律**：用结构说清复杂度，不靠数字炫规模。

---

## 10. 下一步（V2 候选）

| 优先级 | 候选功能 | 价值 |
|:------:|---------|------|
| 高 | **移动端适配** | 管理层在手机/平板上快速查看中台现状 |
| 高 | **服务详情页 PDF 导出** | 给董事会的纸质版材料，1 服务 1 页 |
| 中 | 国际化（英文版） | 海外团队 / 跨境合作时直接复用 |
| 中 | 全局搜索增强（按链路段 / 业务域过滤） | 快速定位服务（已实现基础 Cmd+K 模糊匹配） |
| 低 | V2 验收：2 级 / 3 级下钻的更多交互细节 | 持续打磨 CEO 体验 |
| 低 | 服务状态健康度集成（从 Prometheus 拉取） | 把"自画像"升级为"实时仪表盘" |

> V2 启动前，需评估"是否从 CEO 视角扩展到产品 / 运营视角"——
> 当前版本完全为 CEO 设计，**非研发同事第一视角**仍是产品 / 运营 / 管理层。

---

## 附录：与 DESIGN.md / V1 验收的对应关系

- 详细设计：`DESIGN.md`（V3.0，2026-06-08）
- V1 验收逐条证据：`output/acceptance/v1-checklist.md`
- 性能原始数据：`.long-run-agent/webbridge/09-perf-data.json` / `09-perf-data-dev.json`
- Web 桥检查报告：`.long-run-agent/webbridge/01-home.md` ~ `07-e2e-flow.md` + `09-perf.md`
- 项目状态快照：`output/PROJECT_STATUS.md`
- 端到端测试：`e2e/ceo-flow.spec.ts`（6 步 CEO 关键路径）
- 单元测试：`src/parser/__tests__/` + `src/utils/__tests__/`（共 11 个测试用例）

**sys-chart V1.0 已具备生产可用性。**
