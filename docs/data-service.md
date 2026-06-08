# data-service 开发设计

> 本文档把产品边界转成可落地的技术设计。业务定位和禁止项以 `FOUNDATION.md` 为最高依据。

## 1. 系统定位

data-service 是数据中台面向业务前台的稳定 API 门面，底层复用既有规则驱动数据引擎。它不管理爬虫任务调度、不做舆情分析看板、不提供收藏夹和跟踪策略编排；系统负责接入上游原始数据、标准化、执行规则、保存标签结果、抽检反馈和投递下游，同时补齐内容列表、详情、流式变化、AI 预检、标签结果回传和标签字典查询。

## 2. MVP 目标

2 个月内交付一套可运行系统：业务方可以通过 React Flow 画布配置 DAG 规则，Kafka 流入的数据能被自动标准化，经 SQL 过滤、硬规则、NLP 外部服务、LLM/MCP 等节点打标签，结果可查询、可投递、可抽检、可反馈，并能按规则版本和 ExecutionProfile 计算基础效果指标。

## 3. 主链路

```text
Kafka crawler.raw.normalized
  -> kafka-consumer goroutine
  -> raw_data(PENDING)
  -> normalize-worker
  -> standard_entity(PENDING)
  -> rule-engine-worker
  -> processing_result + label + outbox_events
  -> sink-worker
  -> HTTP callback or content.tagging.result

Business facade /api/v1
  -> content_plan_rel + standard_entity + content_ai_result + content_metric_snapshot
  -> list/detail/stream/precheck/tagging batch result/tags query
```

## 4. 分层设计

```text
L5-Gateway      Connect API, middleware, routing
L3-Authz        JWT validation, permission check, rate limit
L4-Service      orchestration, transaction boundary, adapter dispatch
L2-Domain       entities, state machines, invariants, domain events
L1-Storage      ent repositories, migrations, transactions, outbox polling
Workers         in-process goroutines started by cmd/server
Plugins         adapters injected through service interfaces
```

依赖方向固定：

```text
L5 -> L3 -> L4 -> L2 -> L1
```

插件实现不能被核心层直接 import。L4 只依赖接口，具体实现由 `cmd/server/main.go` 装配。

## 5. 运行模型

首版只有一个 Go 二进制和一个容器。API server 和后台 worker 在同一进程内运行：

| Goroutine | 职责 |
|---|---|
| `kafka-consumer` | 手动提交 offset，写 `raw_data`。 |
| `normalize-worker` | 轮询 `raw_data`，生成 `standard_entity`。 |
| `rule-engine-worker` | 轮询 `standard_entity`，按 ExecutionProfile 执行 DAG。 |
| `sink-worker` | 投递 Outbox 结果到 HTTP 或 Kafka。 |
| `outbox-poller` | 将待发布事件推入 Redis Stream 或标记发布状态。 |
| `scheduler` | 生成抽检任务、计算指标、清理缓存和回收租约。 |

多实例部署时，worker 领取任务必须使用数据库锁或 Redis 分布式锁。

## 6. 核心模型

| 模型 | 表 | 说明 |
|---|---|---|
| RawData | `raw_data` | 上游原始事实，完整保存 payload。 |
| StandardEntity | `standard_entity` | 规则执行和查询展示的唯一输入。 |
| Tag | `tag` | 系统内标签定义。 |
| Rule | `rule` | 规则当前指针。 |
| RuleVersion | `rule_version` | 规则不可变快照。 |
| RuleSet | `rule_set` | 一组规则。 |
| RuleSetBinding | `rule_set_binding` | 规则集和规则关系。 |
| ExecutionProfile | `execution_profile` | 规则/DAG 版本路由与分流。 |
| ProcessingResult | `processing_result` | 一次规则执行输出。 |
| Label | `label` | 单个实体的单个标签结果。 |
| OutboxEvent | `outbox_events` | 投递事务保障。 |
| SamplingTask | `sampling_task` | 抽检任务。 |
| SamplingResult | `sampling_result` | 抽检记录。 |
| Feedback | `feedback` | 人工或业务反馈。 |
| ExternalTagMapping | `external_tag_mapping` | 本地标签与外部标签系统映射。 |
| ContentPlanRel | `content_plan_rel` | 内容与监测计划命中关系投影。 |
| ContentAIResult | `content_ai_result` | 情感、风险等级、相关性等 AI 判定结果投影。 |
| ContentMetricSnapshot | `content_metric_snapshot` | 内容指标和变化快照。 |
| ContentManualRevision | `content_manual_revision` | 人工修正和锁定记录。 |
| ContentStar | `content_star` | 用户态星标查询投影。 |
| CrawlerIngestRecord | `crawler_ingest_record` | 入库前 AI 预检记录。 |

## 7. 规则 DAG

本期规则执行使用 DAG：

```text
ExecutionProfile
  -> DAG(entry)
  -> SQL_FILTER / HARD_RULE / NLP_MODEL / LLM_MODEL / CONDITION / MERGE
  -> processing_result + label + dag_trace
```

- `SQL_FILTER` 使用 AST 生成参数化 SQL，只返回命中 entity id 子集。
- `HARD_RULE` 执行本地 AST 规则，确定性命中可产生 `confidence=1.0` 的标签。
- `NLP_MODEL` 调用外部 NLP 服务，按节点配置做标签映射。
- `LLM_MODEL` 调用第三方 MCP Tool，Prompt 管理由 MCP 工具承载。
- `CONDITION` 使用 AST 表达式控制边是否激活。
- `MERGE` 合并多路标签候选。
- 结果合并按 `(entity_id, tag_id)` 去重，保留置信度最高结果。
- 每个节点必须写入 `processing_result.dag_trace`，用于排查为何命中或未命中。

## 8. 可靠性原则

- Kafka auto commit 必须关闭，DB 事务提交成功后再提交 offset。
- Kafka 写入 `raw_data` 必须使用 `INSERT ... ON CONFLICT` 或等价 upsert，唯一约束冲突视为幂等成功。
- 爬虫原始 Topic 先由 `crawler-adapter` 对齐到 `crawler.raw.normalized`，worker 主链路只消费平台统一入口。
- Consumer 必须按中间表积压执行背压，超过红线时暂停消费。
- 原始 payload 永久保留，标准化失败也可追溯和回放。
- `content_hash` 用于检测同 source_id 的内容变更，禁止静默丢弃更新。
- 业务结果和 Outbox 同事务写入。
- 投递至少一次，下游按 `idempotency_key` 幂等。
- worker 支持优雅关闭、租约回收和提交前租约校验。
- HTTP 投递重试使用 Full Jitter，Kafka 输出 Partition Key 为 `entity_id`。
- Scheduler 负责标准化失败率告警、Outbox 清理、缓存失效广播和过期租约回收。
- 所有链路日志必须带 `trace_id`。

## 9. 首版验收

- `go test ./...`、`buf lint`、`buf generate` 通过。
- `migrate up/down` 可重复执行。
- Kafka 输入能生成 `raw_data -> standard_entity -> processing_result -> label -> outbox_events`。
- 规则配置、版本、查询、抽检、反馈 API 可用。
- 管理台只使用 generated client 或同形 mock client。
