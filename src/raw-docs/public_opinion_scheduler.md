# public_opinion_scheduler

> 舆情数据采集调度系统。接收上游业务平台的采集任务，编排调度、分发执行、状态追踪、结果回调。

## 一句话定位

Scheduler 是采集任务的控制面：对外提供 `POST /api/v1/tasks` 接口接收上游任务，内部通过适配层转换为 Job/Run 模型，经 CronEngine 定时触发后通过 Redis 队列分发给 Worker 执行，并通过 HTTP 回调向上游报告运行状态。

## 系统架构

```
上游业务平台
    │ POST /api/v1/tasks
    ▼
┌─────────────────────────────────────────┐
│            Schedule Manager (Go)         │
│  ┌──────────┐  ┌─────────┐  ┌────────┐ │
│  │ Adapter   │→│  Job DB  │→│ Cron   │ │
│  │ (task→job)│  │(Postgres)│  │ Engine │ │
│  └──────────┘  └─────────┘  └───┬────┘ │
│                                 │       │
│  ┌──────────┐  ┌─────────┐  ┌──▼────┐  │
│  │ Callback  │←│ Run     │←│Dispatch│  │
│  │ (→上游)   │  │ Tracker │  │(→Redis)│  │
│  └──────────┘  └─────────┘  └───────┘  │
└─────────────────────────────────────────┘
                    │ Redis RPUSH
                    ▼
┌─────────────────────────────────────────┐
│          Worker Manager (Go)             │
│  ┌──────┐  ┌──────────┐  ┌───────────┐ │
│  │ Pool  │  │ Circuit  │  │Starvation │ │
│  │ Mgr   │  │ Breaker  │  │ Detector  │ │
│  └──┬───┘  └──────────┘  └───────────┘ │
└─────┼───────────────────────────────────┘
      │ gRPC / Redis BLPOP
      ▼
┌─────────────────────────────────────────┐
│         Worker (Python, in container)    │
│  Scrapy spider 进程 × 11                │
│  4 平台：微博 / 豆瓣 / 抖音 / 小红书     │
└─────────────────────────────────────────┘
```

## 技术栈

| 层次 | 技术 |
|---|---|
| 调度服务 | Go 1.25 + ent ORM |
| Worker 进程 | Python 3.11 + Scrapy |
| 数据库 | PostgreSQL 16（Job/Run 持久化） |
| 队列 | Redis 7（任务分发，BLPOP 消费） |
| 消息 | Kafka（采集结果输出） |
| 存储 | MongoDB 7（采集数据）、阿里云 OSS（图片） |
| 通信 | gRPC（SM ↔ Worker）、HTTP（上下游接口） |
| 定时调度 | CronEngine（进程内 cron，支持 time_range 多时段） |
| 容器化 | Docker Compose |

## 对外接口

| 接口 | 方向 | 说明 |
|---|---|---|
| `POST /api/v1/tasks` | 上游 → 我们 | 创建/更新采集任务 |
| `POST /api/v1/runs/status` | 我们 → 上游 | Spider 运行状态回调（RUNNING/SUCCEEDED/FAILED） |
| `GET /healthz` | 运维 | 健康检查 |

## 任务调度模型

```
POST /api/v1/tasks
    │
    ▼
TaskAdapter（适配层）
    │ 字段映射 + spider_name 推导 + schedule 预设
    ▼
crawl_jobs 表（PostgreSQL）
    │
    ├── *_manual → 立即触发 Run
    └── 周期任务 → CronEngine 注册
                    │ 按 schedule 触发
                    ▼
              crawl_runs 表（PostgreSQL）
                    │
                    ▼
              Redis RPUSH → {platform}:queue:{task_type}
                    │
                    ▼
              Worker BLPOP 消费 → Scrapy 执行
                    │
                    ▼
              spider_idle 回调 → POST /api/v1/runs/status
```

## 支持的平台与爬虫

| 平台 | Spider Name | Queue Key | 任务类型 |
|---|---|---|---|
| 微博 | `weibo_hotsearch` | `weibo:queue:hotsearch` | `main_hot_search` / `entertainment_hot_search` |
| 微博 | `weibo_postsearch` | `weibo:queue:postsearch` | `search_hot` / `search_original` / `account` |
| 微博 | `weibo_aisearch` | `weibo:queue:aisearch` | `ai_search` |
| 微博 | `weibo_manual` | `weibo:queue:manual` | `manual` |
| 豆瓣 | `douban_keysearch` | `douban:queue:keyword` | `keyword` |
| 豆瓣 | `douban_group` | `douban:queue:group` | `group` |
| 豆瓣 | `douban_manual` | `douban:queue:manual` | `manual` |
| 抖音 | `douyin_keysearch` | `douyin:queue:keyword` | `keyword` |
| 抖音 | `douyin_manual` | `douyin:queue:manual` | `manual` |
| 小红书 | `xhs_keysearch` | `xhs:queue:keyword` | `keyword` |
| 小红书 | `xhs_manual` | `xhs:queue:manual` | `manual` |

## 项目结构

```
public_opinion_scheduler/
├── scheduler/
│   ├── cmd/scheduler/main.go      # Go 入口
│   ├── internal/
│   │   ├── sm/                    # Schedule Manager
│   │   │   ├── task_adapter.go    # 上游任务适配
│   │   │   ├── cron_engine.go     # 定时调度引擎
│   │   │   ├── job_service.go     # Job/Run CRUD
│   │   │   ├── handler.go         # HTTP handler
│   │   │   ├── run_guard.go       # 运行限流/熔断
│   │   │   └── callback.go        # 状态回调
│   │   ├── wm/                    # Worker Manager
│   │   │   ├── orchestrator.go    # 编排器
│   │   │   ├── dispatcher.go      # 任务分发
│   │   │   ├── pool.go            # Worker 池
│   │   │   ├── circuit_breaker.go # 熔断器
│   │   │   └── starvation.go      # 饥饿检测
│   │   ├── config/                # 配置加载
│   │   ├── store/ent/             # Ent ORM schema
│   │   └── templates/             # 爬虫任务模板（按平台）
│   ├── proto/                     # Protobuf 定义
│   ├── worker/                    # Python Worker（Scrapy 容器内）
│   ├── docker-compose.yml
│   ├── Dockerfile
│   └── Makefile
├── docs/
│   └── 数据采集容器部署方案_v3.2.md  # 系统架构设计文档
└── .long-run-agent/               # LRA 任务记录
```

## 快速开始

```bash
# 构建
cd scheduler && make build

# 启动基础设施
docker compose up -d postgres redis kafka mongodb

# 启动调度器
./bin/scheduler --config configs/dev.yaml

# 下发任务测试
curl -X POST http://localhost:8000/api/v1/tasks \
  -H 'Content-Type: application/json' \
  -d '{"platform":"微博","task_name":"main_hot_search","plan_id":"test_001","enabled":"t"}'
```

## 关键设计约束

- Job/Run 全部使用 ULID，应用层生成，数据库禁止自增 ID。
- `plan_id` = `job_id`，上游透传，作为去重键。
- `*_manual` 类任务立即执行，不进 CronEngine。
- CronEngine 支持 `time_range` 多时段调度（如 08:00-18:00 每 30 分钟 + 20:00-22:00 每 5 分钟）。
- 状态回调为差值计算：`items_collected = current_count - start_count`，非累计。
- Redis 队列 key 格式：`{platform}:queue:{task_type}`，Worker 通过 BLPOP 阻塞消费。

## 文档索引

| 内容 | 文档 |
|---|---|
| 系统架构设计（完整版） | `docs/数据采集容器部署方案_v3.2.md` |
| 对外接口契约 | 同上 §12.1 |
| 数据库表结构 | 同上 §4 |
| Worker Manager 设计 | 同上 §5 |
| 爬虫 Spider 实现 | `public_opinion_spider` 项目 |
| 下游数据服务 | `data-service` 项目 |
