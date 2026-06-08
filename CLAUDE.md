# sys-chart — 中台业务服务可视化项目介绍

## 项目定位

`sys-chart` 是一个**文档驱动的可视化项目**，目标是把 `docs/` 目录下的中台业务服务设计文档，自动（结合人工）转成直观的可视化项目介绍 —— 架构图、模块关系、服务依赖、能力矩阵等，让非研发同事（产品、运营、管理层）也能快速理解整套中台服务体系。

**输入**：`docs/*.md`（架构规范 + 各业务服务设计文档）
**输出**：可视化的项目介绍页面（架构总览 / 单服务详情 / 服务间调用关系 / 能力盘点）

---

## 目录结构

```
sys-chart/
├── docs/                   # 输入：所有中台业务服务的设计文档（Markdown）
│   ├── architecture.md             # 整体架构规范（5层核心 + N插件）
│   ├── GATEWAY_BEST_PRACTICES.md   # API Gateway 最佳实践
│   ├── auth-center.md              # 统一鉴权中心
│   ├── tag-sense.md                # 标签系统
│   ├── data-service.md             # 数据服务
│   ├── crawler-platform.md         # 爬虫中台
│   ├── opinion-service.md          # 舆情运营平台后端
│   ├── phone-control.md            # 手机/设备控制
│   └── public_opinion_scheduler.md # 舆情调度器
├── src/                    # 输出：可视化页面源码（待创建）
├── output/                 # 输出：构建产物、最终可视化页面（待创建）
└── README.md               # 项目说明（待创建）
```

> **重要约定**：`docs/` 是**只读输入**，不要修改其中的源文档，所有加工逻辑放在 `src/` 中。

---

## docs/ 文档清单与服务映射

| 文档 | 对应服务 | 核心能力（可视化时重点提炼） |
|------|---------|------------------------------|
| `architecture.md` | 整体架构 | 5层核心（L1-Storage / L2-Domain / L3-Authz / L4-Service / L5-Gateway）+ N插件、依赖铁律、技术栈选型 |
| `GATEWAY_BEST_PRACTICES.md` | API Gateway | 路由、限流、鉴权、协议适配、链路追踪 |
| `auth-center.md` | 鉴权中心 | 双服务架构（Gateway + Auth）、权限模型、迁移到 vibe-go 框架 |
| `tag-sense.md` | 标签系统 | 三级标签管理、通用打标、规则引擎（内置+外接）、版本管理 |
| `data-service.md` | 数据服务 | 数据汇聚/分发能力 |
| `crawler-platform.md` | 爬虫中台 | 任务调度、Python 爬虫集群管理、容器编排 |
| `opinion-service.md` | 舆情运营平台 | 业务接口（前后端契约）、proto 真源、错误语义 |
| `phone-control.md` | 手机控制 | 设备管控、指令下发 |
| `public_opinion_scheduler.md` | 舆情调度 | 任务编排、调度策略 |

---

## 核心数据流

```
docs/*.md  ──►  解析器（提取：服务名 / 职责 / 依赖 / 接口 / 技术栈）
                          │
                          ▼
                  结构化数据模型（JSON / Graph）
                          │
            ┌─────────────┼─────────────┐
            ▼             ▼             ▼
       架构总览图    单服务详情页   服务依赖关系图
```

---

## 文档解析要点（生成可视化时关注）

每篇服务文档至少提取以下维度，统一成结构化数据：

1. **服务基础信息**：名称、定位、版本号、文档状态
2. **核心能力**：3~7 条 bullet，可直接作为能力卡片
3. **技术栈**：语言、框架、数据库、中间件、协议
4. **对外接口**：HTTP / gRPC 端点、协议（Connect 双模？）
5. **上下游依赖**：依赖哪些服务、被哪些服务依赖
6. **架构层级**：在 5 层核心（Gateway/Authz/Service/Domain/Storage）中的位置
7. **关键流程**：核心业务时序（任务下发 / 鉴权 / 打标 / 爬取等）

---

## 实施原则

- **只读 docs/**：源文档是其他项目的真源，不在本项目中修改
- **解析与展示解耦**：解析器输出结构化 JSON，前端只消费 JSON
- **优先覆盖全部 9 篇文档**，再深入单服务细节
- **可视化优先用图（架构图、依赖图、时序图）**，避免大段文字堆砌
- **保持与 `architecture.md` 中"5层核心 + N插件"的口径一致**，所有服务都按这个分层框架定位
- **构建产物放 `output/`**，源文件放 `src/`，便于部署和回滚

---

## 关联项目

`sys-chart` 是 KingCode 工作区下**纯文档/可视化项目**，与以下运行时项目是上下游关系（不要在 sys-chart 中运行这些服务）：

- `api-gateway`（8080）— API 网关
- `auth-center` / `auth-center2`（8081）— 鉴权中心
- `tag-sense`（8082）— 标签系统
- `data-service` — 数据服务
- `crawler-platform` — 爬虫中台
- `opinion-service` — 舆情运营平台
- `phone-control` — 设备控制
- `public-opinion-scheduler` — 舆情调度

详见父目录 `../CLAUDE.md` 中关于端口、Docker、依赖的完整说明。

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Project**: {project_name}
**Description**: {project_description}

## Architecture

{project_architecture}

## Task Management

This project uses **LRA** for task tracking.
See [lra.md](lra.md) for command reference.

## Quick Start

```bash
lra ready              # Find available work
lra show <id>          # View task details
```

<!-- BEGIN LRA CLAUDE SECTION -->

## LRA Task Management

This project uses **LRA** profile: **{profile}**

- Detailed guide: [lra.md](lra.md)
- Use `lra` for all task management
- Run `lra ready` before starting work
- ❌ Do not use markdown TODO lists

<!-- END LRA CLAUDE SECTION -->
