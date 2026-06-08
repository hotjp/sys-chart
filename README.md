# sys-chart

> 中台业务服务可视化项目 — 把 `docs/*.md` 变成 CEO 也能一眼看懂的中台全景图

`sys-chart` 是一个**文档驱动的可视化项目**：以 `docs/` 目录下的中台业务服务设计文档为唯一真源，自动（结合人工）抽取每个服务的定位、能力、依赖、链路位置，并渲染成面向非研发同事（产品、运营、管理层）的可视化页面，让整套中台服务体系"看得见、说得清、讲得透"。

它本身**不运行任何业务服务**——所有运行时服务（API Gateway、Auth Center、Tag Sense 等）都部署在 KingCode 工作区的其他子项目中，`sys-chart` 只做一件事：把它们的"自我介绍"变成图和卡片。

---

## 它能看什么

围绕"中台全景"这一目标，sys-chart 提供 **5 个切面**的视图，按需切换：

| # | 切面 | 看什么 | 默认入口 |
|---|------|--------|---------|
| 1 | **数据流转** | 一条原始数据如何从外部平台流过采集→调度→标准化→标签化→业务应用→客户，金框高亮"舆情判断"业务概念 | 首页默认 |
| 2 | **多角色** | 同一套中台，对 CEO / 业务负责人 / 技术负责人 各自意味着什么 | 切面 2 |
| 3 | **未来提效** | 中台化之后省了哪些事：少做鉴权、少接客户端、少建账号体系 | 切面 3 |
| 4 | **业务域** | 按业务域（基础设施 / 内容 / 营销 / 风控 …）看服务分布 | 切面 4 |
| 5 | **架构** | 按"5 层核心 + N 插件"分层看服务在架构中的位置 | 切面 5 |

每张图都支持 **5 级下钻**：

1. **总览图** — 一眼看到中台全景
2. **服务关系** — 单个服务在数据流中的上下游
3. **能力卡片** — 这个服务到底能干什么、对外暴露什么接口
4. **技术栈与依赖** — 用什么语言、数据库、中间件，依赖谁、被谁依赖
5. **关键流程时序** — 核心业务的请求-处理-响应全链路

---

## 目录结构（速览）

```
sys-chart/
├── docs/                   # 输入：所有中台业务服务的设计文档（Markdown，只读）
├── src/                    # 前端源码（React + Vite + Tailwind）
│   ├── data/               # 结构化数据（services.json / chain.ts / architecture.ts …）
│   ├── parser/             # md → JSON 解析器
│   ├── components/         # 可视化组件（链路图 / 角色卡 / 能力卡 …）
│   └── App.tsx             # 5 切面路由
├── scripts/parse-docs.mjs  # npm run parse 的入口
├── DESIGN.md               # 详细设计文档
├── CLAUDE.md               # 项目说明（给 Claude Code 看）
└── README.md               # 本文件
```

> `docs/` 是其他项目的真源，**只读**；所有加工逻辑都在 `src/`。

---

## 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 启动可视化页面（Vite Dev Server，HMR）
npm run dev
# → http://localhost:5173

# 3. （可选）重新从 docs/ 解析数据
npm run parse

# 4. 生产构建
npm run build
npm run preview

# 5. 跑单元测试
npm test
```

---

## 如何新增一个服务

> 目标：在一个新中台服务完成设计稿后，**5 步**把它接入可视化页面，参与链路展示。

1. **写设计稿**：在 `docs/<service-id>.md` 写设计文档（参考其它服务的结构）
   - 建议包含：定位 / 核心能力 / 技术栈 / 对外接口 / 上下游依赖 / 关键流程
   - 范例：`docs/tag-sense.md`、`docs/auth-center.md`

2. **配链路位置**：编辑 `src/data/chain.ts`，在对应阶段 stage 的 `services` 数组加 id
   ```ts
   // src/data/chain.ts
   { stage: 5, label: '标签化', services: ['tag-sense'], dataState: '标签化数据' }
   //                                  ^^^^^^^^^^^^  新服务加到这里
   ```

3. **填业务字段**：编辑 `src/data/services.json`，新增条目，至少填：
   ```json
   {
     "id": "my-new-service",
     "name_zh": "我的新服务",
     "name_en": "My New Service",
     "domain": "infrastructure",
     "role_in_midplatform": "它在整套中台里做什么、对谁负责（1~2 句业务话术）",
     "access_value": ["接入后能省什么 / 拿到什么（3~5 条 bullet）"],
     "chain_stage": 5,
     "chain_stage_label": "标签化",
     "in_chain_concept": null
   }
   ```
   - 其余字段（`techStack` / `keyFlows` / `positioning` 等）由解析器自动从 md 抽取

4. **跑解析器**：`npm run parse` —— 自动从 md 抽取技术栈 / 能力 / 依赖 / 流程

5. **刷新页面**：`npm run dev` 浏览器自动 HMR，新服务出现在链路图上

> 接入完成后，访问首页就能看到它出现在对应阶段的卡片里；点开卡片可下钻到能力 / 技术栈 / 关键流程视图。

---

## 关联项目

`sys-chart` 是 KingCode 工作区下**纯文档/可视化项目**，与以下运行时项目是上下游关系（不要在 sys-chart 中运行这些服务）：

| 项目 | 端口 | 说明 |
|------|------|------|
| `api-gateway` | 8080 | API 网关 |
| `auth-center` / `auth-center2` | 8081 | 鉴权中心 |
| `tag-sense` | 8082 | 标签系统 |
| `data-service` | — | 数据服务 |
| `crawler-platform` | — | 爬虫中台 |
| `opinion-service` | — | 舆情运营平台 |
| `phone-control` | — | 设备控制 |
| `public-opinion-scheduler` | — | 舆情调度 |

详见父目录 `../CLAUDE.md` 中关于端口、Docker、依赖的完整说明。

---

## 维护者约定

- `docs/` 是只读输入，不要修改
- 解析与展示解耦：解析器输出结构化 JSON，前端只消费 JSON
- 优先覆盖全部 9 篇服务文档，再深入单服务细节
- 可视化优先用图（架构图、依赖图、时序图），避免大段文字堆砌
- 保持与 `architecture.md` 中"5 层核心 + N 插件"的口径一致
