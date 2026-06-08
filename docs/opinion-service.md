# 舆情运营平台后端开发文档

> 版本：V2.0-Backend Split  
> 文档日期：2026-04-20  
> 来源：由 `舆情运营平台_架构设计开发文档.md` 拆分整理  
> 适用角色：后端研发、接口联调、测试  
> 配套文档：[舆情运营平台前端开发文档](./舆情运营平台_前端开发文档.md)

---

## 1. 文档定位

### 1.1 目标

本文是一期后端开发的执行文档，目标不是重复产品说明，而是把后端需要先落地并冻结的内容收敛成一份可执行规范，确保：

- 后端可以先独立完成主链路开发；
- 前端后续只依赖 `api-gateway` 暴露的 `/api/v1/*` 契约即可开发；
- 前后端在不共享实现细节的情况下，仍能按统一入参、出参和错误语义成功联调。

### 1.2 真源规则

1. 对前端开放的 `/api/v1/*` HTTP JSON 接口，其路径、字段、状态枚举、错误语义以本文为后端真源。
2. 服务内部仍以 `proto + connect-go` 为接口真源；网关输出的 HTTP JSON envelope 是前端消费真源。
3. 前端只能依赖本文明确写出的字段和示例，不得自行推断隐藏字段或额外状态值。
4. 后端若修改字段、状态枚举、错误码、分页结构、请求头要求，必须同步更新本文和前端文档后，再交付前端。
5. 本文中少量原文未单列但前端必须知道的枚举值，按一期执行口径补齐；补齐项如需调整，必须先更新文档。

### 1.3 建议阅读顺序

1. 先看第 2 章明确一期边界。
2. 再看第 3、4 章冻结架构与联调总原则。
3. 开发具体模块时查看第 5、6、7 章。
4. 给前端交付接口时，以第 8、9 章作为联调清单。

---

## 2. 一期范围与非目标

### 2.1 一期必须完成

- 任务创建、启用、停用、归档
- 信息配置与输入规范模板绑定
- 监测计划配置、启停、采集下发、回传接入
- 内容入库、快照、AI 结果归一化、人工修正、星标、手工补录
- React Flow 设计态定义接收、Eino 编译发布、任务级工作流实例运行
- 模板、定向数据源、成员管理
- 报告导出异步任务

### 2.2 一期不做

- 平台内重建登录中心、权限中心、标签中心
- 通用低代码平台
- 跨任务分析大盘
- 数据分析 / AI 对话正式能力
- 多租户、算法训练平台、统一规则中心

---

## 3. 后端总体架构

### 3.1 分层模型

```text
前端（host + public-opinion-center）
    ↓
api-gateway（L5）
    ↓
Authz（L3）
    ↓
Service（L4）
    ↓
Domain（L2）
    ↓
Storage（L1）
    ↓
外部依赖 / 插件（AI、爬虫、报告、通知）
```

依赖方向固定为：

```text
L5 Gateway → L3 Authz → L4 Service → L2 Domain → L1 Storage
```

### 3.2 服务边界

| 服务 / 逻辑域 | 语言 | 核心职责 | 主要依赖 |
|---|---|---|---|
| `api-gateway` | 共享 Go 网关 | API 注册、认证中间件、路由转发、协议适配、Header 透传 | `auth-center`、各业务服务 |
| `task-service` | Go | 任务、成员、信息配置、任务状态流转、归档屏障 | `auth-center`、PostgreSQL、Redis |
| `plan-service` | Go | 监测计划、启停、采集下发主控 | `auth-center`、`crawler-adapter`、PostgreSQL、Redis |
| `config-service` | Go | 模板、定向数据源 | `auth-center`、标签系统、PostgreSQL |
| `data-service` | Go | 内容入库、去重、查询、快照、AI 结果归一化、人工修正 | 标签系统、Kafka、OpenSearch、PostgreSQL |
| `workflow-service` | Go | 定义接收、发布校验、Eino 编译、实例绑定、运行态、人工确认 | `auth-center`、`ai-service`、Kafka、PostgreSQL、Redis |
| `crawler-adapter` | Go | 爬虫中台适配、采集请求下发、回调接入 | 爬虫中台、Kafka、PostgreSQL |
| `ai-service` | FastAPI | Workflow 内 AI 节点、文本处理 | LLM / Python 生态 |
| `report-service` | FastAPI | 报告 HTML / PDF / Word 渲染 | 模板渲染、对象存储 |

### 3.3 一期落地策略

1. 逻辑边界必须按上表拆清楚。
2. 进程部署可以先收敛为 `opinion-core-service`、`crawler-adapter`、`ai-service` 少量进程。
3. 即使暂不独立部署，`task`、`plan`、`config`、`data`、`workflow` 的 package、proto、表归属、事件归属也不能混。
4. 对前端暴露的入口永远只有 `api-gateway`，前端不直连内部服务。

### 3.4 外部系统边界

| 外部系统 | 本系统使用方式 | 本期边界 |
|---|---|---|
| `auth-center` | 登录、刷新、退出、用户目录、全局权限检查 | 不在本系统重建登录和权限体系 |
| 爬虫中台 | 监测计划下发、采集回传、执行状态 | 本系统只保留业务投影和审计字段 |
| 标签系统 | 标签字典查询、打标结果回调消费 | 本系统不自建标签中心 |
| AI 原生规则引擎 | 内容相关性 / 情感 / 风险等权威判断 | 本系统只做结果归一化，不管理规则定义 |

### 3.5 Go 服务统一选型

后端统一采用 `Go 主控服务 + Eino 工作流运行态 + FastAPI 平台内 AI / 文档渲染能力`，Go 服务选型以原文为准，不因拆分文档而漂移。

| 类别 | 统一选型 | 说明 |
|---|---|---|
| API 协议 | `connect-go` | 同时支持 gRPC 与 HTTP+JSON |
| Protobuf | `buf + protoc-gen-go` | 统一 API 定义、生成、lint 与 breaking change 检查 |
| HTTP 宿主 | `net/http` | 作为 connect-go 底座，不额外引入 Gin/Echo/Fiber |
| ORM / 数据访问 | `ent（底层 pgx/v5）` | 类型安全查询与 PostgreSQL 主库访问 |
| ID 方案 | `ULID` | 全局唯一、时间有序、适合跨服务事件链路 |
| 配置管理 | `koanf` | 显式依赖注入，避免全局单例式配置 |
| 日志 | `log/slog` | 结构化 JSON 日志 |
| 链路追踪 | `OpenTelemetry` | 对接 OTLP exporter |
| Metrics | `OpenTelemetry + Prometheus` | 统一采集 P50/P95/P99、错误率和业务计数 |
| Redis | `go-redis` | 缓存、幂等、分布式锁、短生命周期运行态 |
| Kafka | 官方或成熟 Go 客户端 | 承接采集事件、AI 结果事件、Workflow 触发事件 |
| Workflow 引擎 | `Eino` | 由 `workflow-service` 内嵌负责定义编译、运行、回放、中断和恢复 |
| 数据迁移 | `golang-migrate` | 版本化 SQL 迁移 |
| 测试 | `testify + gomock + testcontainers-go + miniredis` | 覆盖单测、接口 Mock、集成测试 |

### 3.6 FastAPI 适用边界

FastAPI 只落在“Python 生态明显优于 Go，且不承载事务主控”的能力域。

| 能力域 | 是否建议使用 FastAPI | 评估结论 |
|---|---|---|
| `ai-service` | 建议保留 | Workflow AI 节点、Prompt 组装、模型 SDK、结构化输出解析更受益于 Python 生态 |
| `report-service` | 条件保留 | 若报告导出明确采用 Python 文档渲染链路，保留 FastAPI 更合适 |
| `analysis-service` | 一期不需要 | 一期暂缓，不作为必须部署服务 |
| `api-gateway`、`task-service`、`plan-service`、`config-service`、`data-service`、`workflow-service`、`crawler-adapter` | 不建议使用 | 这些服务承接协议、权限、事务、状态机、Outbox、Kafka 和 Eino 主控，应保持 Go 主实现 |

结论：

1. 一期真正需要保留 FastAPI 的核心能力只有 `ai-service`。
2. `report-service` 可按报告渲染方案决定是否独立保留或并入 `ai-service` 运行时。
3. 除 AI / 文档渲染外，其余主链路不再扩散 FastAPI，避免形成双主控架构。

---

## 4. 契约优先与联调总原则

### 4.1 对前端的唯一入口

1. 前端只能访问 `api-gateway` 暴露的 `/api/v1/*`。
2. 登录、刷新、退出虽由 `auth-center` 提供能力，但路径仍经 `api-gateway` 对外暴露。
3. 下游服务只信任 `api-gateway` 注入的 `X-User-ID`、`X-Username`、`X-Role`、`X-Request-Id`。

### 4.2 统一请求头

前端到网关至少带：

```http
Content-Type: application/json
Authorization: Bearer {access_token}
X-Request-Id: req_xxx
X-Idempotency-Key: idem_xxx
```

系统间接口可额外带：

```http
X-App-Id: internal_service
X-Timestamp: 1776052800
X-Nonce: nonce_xxx
X-Signature: sha256=xxx
```

### 4.3 统一响应体

列表与详情都使用 HTTP JSON envelope：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_20260416_0001",
  "timestamp": "2026-04-16T11:30:00+08:00",
  "data": {}
}
```

分页结构固定为：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_20260416_0002",
  "timestamp": "2026-04-16T11:31:00+08:00",
  "data": {
    "total": 120,
    "page": 1,
    "page_size": 20,
    "list": []
  }
}
```

### 4.4 统一错误语义

| 业务语义 | Connect Code | HTTP Status | HTTP JSON `code` |
|---|---|---|---|
| 参数非法 | `invalid_argument` | 400 | 400 |
| 未认证 | `unauthenticated` | 401 | 401 |
| 无权限 | `permission_denied` | 403 | 403 |
| 资源不存在 | `not_found` | 404 | 404 |
| 状态冲突 | `failed_precondition` | 409 | 409 |
| 幂等冲突 | `already_exists` | 409 | 40901 |
| 下游异常 | `unavailable` | 503 | 503 |
| 系统内部错误 | `internal` | 500 | 500 |

要求：

1. 同一业务错误在 Connect 与 HTTP JSON 下语义必须一致。
2. `message` 面向前端展示和排错，内部诊断进入日志和 Trace，不直接透出堆栈。
3. 前端做按钮隐藏只能作为体验优化，不能代替服务端鉴权。

### 4.5 统一权限链路

所有任务域操作统一走“三段式”：

1. `api-gateway` 校验 `access_token` 并解析用户上下文。
2. 对应服务调用 `auth-center` 检查全局权限点。
3. 服务内再检查资源级权限，如 `task.owner_user_id`、`task_member`、`workflow_manual_task`。

权限码统一采用 `{resource}:{action}` 形式，一期至少包含：

- `task:create`
- `task:update`
- `task:archive`
- `plan:write`
- `content:manual_revise`
- `workflow_definition:create`
- `workflow_definition:update`
- `workflow_definition:publish`
- `workflow_instance:bind`
- `report:create`
- `member:update`

缓存约束：

1. `auth-center` 内部可缓存权限结果 1 小时。
2. 业务服务本地 Redis 缓存权限检查结果最长 5 分钟。
3. 缓存失效后必须回源；回源失败时按失败处理，不绕过鉴权。

### 4.6 联调与 Mock 规则

1. 外部依赖未就绪时，只允许使用 mock / contract test。
2. 不允许在本系统里临时自建登录中心、权限中心、标签中心。
3. 前端接入前，后端必须至少冻结：
   - 路由路径
   - 请求体字段
   - 成功响应体字段
   - 常见失败码
   - 状态枚举与筛选值
4. 若某接口先用 mock，mock 形状必须与本文完全一致。

### 4.7 联调前置

联调前必须确认以下事项：

1. `auth-center` 可提供 `/api/v1/auth/login`、`/api/v1/auth/refresh`、`/api/v1/auth/users*`、`/api/auth/permission/check*`，并满足本文字段与错误语义。
2. 标签系统可提供 `/api/v1/tags/query`，并冻结情感、风险等级、相关性等标签字典编码映射。
3. 爬虫中台已明确“权威表结构 / 业务投影字段”边界，本系统不重复定义采集执行宽表。
4. 共享 `api-gateway` 已开通项目注册能力，并明确 Connect Handler 挂载方式、中间件扩展点、Header 透传白名单和项目级限流配置流程。
5. 外部系统未就绪时，开发环境只允许用 mock / contract test 替代，不允许在业务平台内形成临时替代中心能力。

### 4.8 Go 服务分层职责

#### L5 API Gateway

- Connect Handler 接入
- API 注册
- 请求路由与转发
- 协议适配
- 认证中间件
- Header 透传
- 全局限流
- TLS 终止、CORS、Recover、Metrics、Logging

中间件顺序固定为：

```text
Recover → RequestID → Metrics → Logging → CORS → Auth → Routing
```

#### L3 Authz

- 身份验证
- 请求准入控制
- 权限检查
- Rate Limiting
- 任务级访问控制

约束：

1. 所有 RPC 在进入业务层前完成鉴权。
2. 当前用户全局权限检查统一调用 `auth-center` 的 `check` 或 `check-batch`。
3. 权限服务异常时，可读取 Redis 短 TTL 缓存作为保护层；缓存失效后返回失败，不绕过鉴权。
4. 资源级权限判定必须同时满足“全局身份已认证 + 鉴权中心权限通过”与“任务域成员关系 / 指派关系命中”。

#### L4 Service

- 输入校验
- 事务边界组织
- 工作流触发
- 领域对象协调
- 插件调度
- 外部能力调用编排

约束：

1. 所有外部能力通过 `interfaces.go` 定义接口。
2. 禁止 Service 直接 import `plugins/*` 具体实现。
3. 允许在 Service 层复用平台内能力，例如任务归档时停用监测计划与自动化实例。

#### L2 Domain

- 领域实体
- 状态机
- 业务不变量
- 领域事件收集
- 错误码定义

约束：

1. 纯 Go Struct。
2. 除标准库外不引入第三方依赖。
3. 不直接调用外部系统。

#### L1 Storage

- PostgreSQL / Redis / OpenSearch 数据访问
- 事务管理
- 仓储实现
- Outbox 持久化
- 索引同步与缓存失效

约束：

1. 事务写模型必须与 Outbox 在同库同事务中提交。
2. 异步分发通过 Kafka 进行，不允许在事务里直接调用外部系统。

### 4.9 插件机制与目录规范

目录规范：

```text
services/<service-name>/
├── cmd/server/
├── internal/
│   ├── gateway/
│   ├── authz/
│   ├── service/
│   ├── domain/
│   ├── storage/
│   │   ├── postgres/
│   │   ├── redis/
│   │   ├── search/
│   │   └── migrations/
│   ├── dto/
│   ├── model/
│   ├── event/
│   ├── middleware/
│   └── config/
├── plugins/
│   ├── crawler/
│   ├── notify/
│   └── search/
├── api/
│   └── <service>/v1/*.proto
├── buf.yaml
├── buf.gen.yaml
├── Makefile
└── go.mod
```

插件约束：

1. 接口定义放在 `internal/service/interfaces.go`。
2. 插件实现放在 `plugins/*`。
3. `cmd/server/main.go` 完成依赖注入。
4. 插件可配置启停，未启用时注入 `noop` 实现。

### 4.10 数据存储与事件基线

统一存储口径：

- 事务主库：`PostgreSQL`
- 搜索与聚合：`OpenSearch`
- 缓存与运行态：`Redis`
- 异步事件：`Kafka`
- 定义态配置：`JSONB`
- 搜索主链路查询必须带 `task_id`

字段要求：

- 主键统一使用 `ULID` 字符串
- 时间统一使用 `TIMESTAMPTZ`
- 状态字段使用显式枚举，不使用魔法数字
- 审计字段至少包含 `created_by`、`updated_by`、`created_at`、`updated_at`

Outbox 关键字段：

- `id`
- `aggregate_type`
- `aggregate_id`
- `event_type`
- `payload`
- `occurred_at`
- `idempotency_key`
- `status`
- `retry_count`
- `created_at`

Outbox 约束：

1. 业务数据与 Outbox 同事务提交。
2. 后台任务轮询待发送事件并写入 Kafka。
3. 多实例分发使用抢锁或等价机制避免重复发送。
4. 消费失败采用指数退避重试。

### 4.11 运行、观测与测试

可观测性要求：

- 结构化 JSON 日志
- Request ID / Trace ID
- OTel Trace
- Prometheus Metrics

重点指标：

- API 延迟 `P50/P95/P99`
- 错误率
- Kafka backlog
- Redis key/queue 使用量
- OpenSearch 查询耗时
- PostgreSQL 慢查询
- AI 成功率
- Workflow 成功率

测试基线：

- 单元测试：领域不变量、Service 编排、状态流转
- Repository 测试：PostgreSQL / Redis / Search 访问
- API 测试：Connect HTTP + JSON / gRPC 双模
- 鉴权测试：认证失败、越权访问、任务隔离
- 幂等测试：重复创建、重复重试、重复触发
- 集成测试：使用 testcontainers-go 进行数据库与 Redis 隔离测试

### 4.12 本次拆分补齐的枚举

原总文档中以下状态值只写了行为、未单列枚举。为了保证前后端独立开发，本文冻结如下：

- `monitor_plan.status`：`active`、`disabled`
- `workflow_instance.status`：`active`、`disabled`

如实现时需要增补新值，必须先更新前后端文档。

---

## 5. 模块级开发规范

### 5.1 任务、信息配置与成员

#### 核心实体

- `task`
- `task_form_value`
- `task_member`

#### 任务状态

| 状态 | 含义 | 允许进入方式 | 关键限制 |
|---|---|---|---|
| `draft` | 草稿 | 创建任务 | 不允许启用监测计划或工作流实例 |
| `active` | 启用 | `draft` / `paused` 启用 | 允许采集和自动化 |
| `paused` | 停用 | `active` 停用 | 不产生新采集调度，不触发工作流 |
| `archived` | 归档 | `draft` / `active` / `paused` 归档 | 全量只读保留 |

#### 后端必须保证

1. `task.owner_user_id` 是负责人真源。
2. `task_member(role = owner)` 是负责人投影，必须与 `task.owner_user_id` 同事务一致。
3. 任务启用前必须校验：
   - `input_template_version_id` 指向已发布输入模板版本；
   - `task_form_value` 通过模板 JSON Schema 校验；
   - 负责人存在且唯一；
   - 当前用户具备负责人操作权限。
4. 任务归档触发 `archive barrier`：
   - 所有监测计划停用；
   - 所有工作流实例停用；
   - 未开始的 `workflow_run`、`report_job` 取消；
   - 正在运行的工作流只允许当前原子节点收尾；
   - `workflow_manual_task` 统一收口；
   - 历史内容、报告记录只读保留。

归档白名单补充：

1. “归档后不再产生新业务数据”仅指用户触发的新建、编辑、重跑、发布、补录、启停等业务动作。
2. 以下系统收尾写入不视为新增业务数据：
   - `workflow_run.status`、`workflow_step_run.status/finished_at`、`workflow_manual_task.status`
   - 已在归档前进入 `rendering` 的 `report_job.status` 与对应 `report_file`
   - 已在归档前进入 `evaluating` 的 `content_ai_result.result_status/error_message/updated_at`
   - `crawler_ingest_record`、审计日志、Outbox 与必要的补偿记录
3. 白名单之外的任何表新增、业务主记录变更或对外副作用触发，都必须在任务归档后立即拒绝。

#### 对前端暴露接口

- `GET /api/v1/tasks`
- `POST /api/v1/tasks`
- `GET /api/v1/tasks/{task_id}`
- `GET /api/v1/tasks/{task_id}/info`
- `POST /api/v1/tasks/{task_id}/info`
- `POST /api/v1/tasks/{task_id}/enable`
- `POST /api/v1/tasks/{task_id}/disable`
- `POST /api/v1/tasks/{task_id}/archive`
- `GET /api/v1/tasks/{task_id}/members`
- `POST /api/v1/tasks/{task_id}/members`
- `POST /api/v1/tasks/{task_id}/owner-transfer`
- `DELETE /api/v1/tasks/{task_id}/members/{user_id}`

### 5.2 模板与定向数据源

#### 模板能力

模板分三类：

- 输入规范模板 `input`
- 输出格式模板 `output`
- 反馈内容模板 `feedback`

模板 / 版本状态统一使用：

- `draft`
- `published`
- `archived`

后端必须保证：

1. 任务只能引用已发布 `input` 模板版本。
2. 报告只能引用已发布 `output` 模板版本。
3. 工作流反馈动作只能引用已发布 `feedback` 模板版本。
4. 已被任务、报告、工作流实例引用的模板版本不允许删除，只能归档。

接口：

- `GET /api/v1/templates?template_type=input|output|feedback`
- `POST /api/v1/templates`
- `GET /api/v1/templates/{template_id}/versions`
- `POST /api/v1/templates/{template_id}/versions`
- `PUT /api/v1/template-versions/{template_version_id}`
- `POST /api/v1/template-versions/{template_version_id}/validate`
- `POST /api/v1/template-versions/{template_version_id}/publish`
- `POST /api/v1/template-versions/{template_version_id}/archive`

#### 定向数据源

状态固定为：

- `draft`
- `active`
- `disabled`
- `invalid`

后端必须保证：

1. `normalized_url` 建唯一索引，避免同平台重复地址。
2. 只有 `active` 的定向数据源可以被 `targeted_source` 计划引用。
3. 已被启用计划引用的定向数据源不能直接禁用，需返回 `failed_precondition`。

接口：

- `GET /api/v1/source-targets?platform=weibo&status=active`
- `POST /api/v1/source-targets`
- `PUT /api/v1/source-targets/{source_target_id}`
- `POST /api/v1/source-targets/{source_target_id}/validate`
- `POST /api/v1/source-targets/{source_target_id}/enable`
- `POST /api/v1/source-targets/{source_target_id}/disable`

### 5.3 监测计划与采集链路

#### 核心实体

- `monitor_plan`
- `monitor_plan_schedule`
- `monitor_plan_keyword`
- `monitor_plan_source_rel`
- `crawler_dispatch_record`
- `crawler_ingest_record`

#### 监测类型约束

| `monitor_type` | `keywords` | `schedules` | `source_target_ids` |
|---|---|---|---|
| `keyword` | 必填 | 必填 | 禁止 |
| `ranking` | 禁止 | 可空 | 禁止 |
| `targeted_source` | 禁止 | 禁止 | 必填 |

#### 后端必须保证

1. 同一任务下 `平台 + 监测类型` 唯一。
2. 计划状态对前端固定暴露为 `active` / `disabled`。
3. 采集下发幂等键为 `dispatch:{plan_id}:{plan_version}:{window_start}`。
4. 爬虫 ack 仅表示已接收，不表示已入库。
5. 晚到回传必须按任务状态处理：
   - `paused` 允许已 ack 回传完成入库；
   - `archived` 只写审计，不创建 / 更新 `content_item`；
   - 无有效 `dispatch_id` 的回传记为 `ignored_invalid_dispatch`。

`crawler_dispatch_record.dispatch_status` 固定使用：

- `pending`
- `dispatching`
- `accepted`
- `cancel_requested`
- `failed`
- `cancelled`

#### 采集下发 payload

```json
{
  "event_id": "01HV7K8X4W6Y9M2N4P6R8T0V1W",
  "dispatch_id": "01HV7K8Y9M2N4P6R8T0V1W2X3Y",
  "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
  "plan_id": "01HV7K7V6R8T0V1W2X3Y4Z5A6B",
  "plan_version": 3,
  "platform": "weibo",
  "monitor_type": "keyword",
  "keyword_rules": ["XX品牌", "XX新品"],
  "schedule_window": {
    "start_time": "08:00",
    "end_time": "12:00",
    "frequency_minutes": 5,
    "fetch_limit": 50
  },
  "source_target_ids": [],
  "idempotency_key": "dispatch:01HV7K7V6R8T0V1W2X3Y4Z5A6B:3:202604160800",
  "requested_at": "2026-04-16T08:00:00+08:00"
}
```

#### 原始内容回传 payload

```json
{
  "event_id": "01HV7K9M2N4P6R8T0V1W2X3Y4Z",
  "dispatch_id": "01HV7K8Y9M2N4P6R8T0V1W2X3Y",
  "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
  "plan_id": "01HV7K7V6R8T0V1W2X3Y4Z5A6B",
  "platform": "weibo",
  "platform_content_id": "weibo_1234567890",
  "publish_time": "2026-04-16T07:55:00+08:00",
  "crawl_time": "2026-04-16T08:00:05+08:00",
  "author_name": "示例用户",
  "title": "XX品牌新品质量问题",
  "content_text": "原始正文内容",
  "metrics": {
    "comment_count": 12,
    "like_count": 35,
    "share_count": 4
  },
  "raw_payload": {},
  "payload_hash": "sha256:xxx",
  "trace_id": "trace_20260416_0001"
}
```

接口：

- `GET /api/v1/tasks/{task_id}/plans`
- `POST /api/v1/tasks/{task_id}/plans`
- `PUT /api/v1/plans/{plan_id}`
- `POST /api/v1/plans/{plan_id}/enable`
- `POST /api/v1/plans/{plan_id}/disable`
- `POST /api/v1/crawler/callbacks/raw-content`

### 5.4 内容、AI 结果与人工修正

#### 核心实体

- `content_item`
- `content_plan_rel`
- `content_snapshot`
- `content_metric_snapshot`
- `content_ai_result`
- `content_manual_revision`
- `content_starred_record`
- `content_timeline`

#### 后端必须保证

1. 同一任务下按 `task_level_dedup_key` 去重，计划命中关系存于 `content_plan_rel`。
2. 标签系统或外部规则引擎返回的值，要归一化映射到：
   - `judgement_type_code`
   - `judgement_value_code`
3. 人工修正按字段级锁定，AI 不得覆盖已锁字段。
4. 前端所需的标签字典，由后端请求标签系统后再返回页面，不允许前端直连标签系统。

#### 内容相关状态

原始入库状态：

- `received`
- `prechecking`
- `precheck_rejected`
- `stored`
- `duplicate_skipped`
- `ignored_task_archived`
- `ignored_invalid_dispatch`
- `failed`

内容生命周期：

- `active`
- `archived`

AI 判断状态：

- `pending`
- `evaluating`
- `evaluated`
- `failed`
- `skipped_manual_locked`

#### 入库前判断输出

```json
{
  "schema_version": "content_ai_precheck.v1",
  "decision": "accept",
  "relevance_score": 0.86,
  "reject_reason_code": "",
  "reason": "内容与任务主体和关键词高度相关",
  "confidence_score": 0.91
}
```

#### 入库后判断输出

```json
{
  "schema_version": "content_ai_result.v1",
  "items": [
    {
      "judgement_type_code": "sentiment",
      "judgement_value_code": "negative",
      "confidence_score": 0.88,
      "reason": "核心表达为质量投诉"
    },
    {
      "judgement_type_code": "risk_level",
      "judgement_value_code": "high",
      "confidence_score": 0.82,
      "reason": "互动量增长快且具备扩散风险"
    }
  ],
  "model_version": "content-risk-v1",
  "prompt_version": "risk-eval-20260416",
  "raw_response": {}
}
```

#### AI 失败与阈值规则

1. 入库前判断默认 `relevance_score >= 0.6` 入库；`relevance_score <= 0.3` 且 `confidence_score >= 0.8` 时拒入库，并写入 `precheck_rejected`。
2. 中间区间或置信度不足时采用 fail-open：允许入库，但 `content_ai_result.result_status = pending`，并标记 `needs_manual_review = true`。
3. 外部规则引擎 / 标签系统调用失败最多自动重试 2 次；仍失败时允许入库并记录 `result_status = failed`、`error_message`、`model_version`、`prompt_version` 和 `input_hash`。
4. 入库后 AI 判断成功后发送 `content.ai_evaluated.v1` 事件；高风险工作流应监听该事件，不直接依赖尚未完成 AI 判断的 `content.created`。
5. 人工已锁定字段不被 AI 覆盖；AI 仍可更新未锁定字段，并在 `content_timeline` 中记录复判原因。
6. 所有 AI 输出必须通过 JSON Schema 校验，解析失败按 AI 调用失败处理。
7. 任务已归档时，若存在尚在执行中的 AI 判断，允许补写 `content_ai_result` 审计字段，但不得再发送 `content.ai_evaluated.v1` 或触发新的任务级自动化。

接口：

- `GET /api/v1/plans/{plan_id}/contents`
- `GET /api/v1/contents/{content_id}`
- `POST /api/v1/contents/{content_id}/manual-revise`
- `POST /api/v1/contents/{content_id}/star`
- `POST /api/v1/contents/manual-import`

### 5.5 工作流定义、实例与运行态

#### 核心实体

- `workflow_definition`
- `workflow_version`
- `workflow_instance`
- `workflow_run`
- `workflow_step_run`
- `workflow_manual_task`
- `workflow_node_registry`

#### 定义态状态

- `draft`
- `validating`
- `published`
- `archived`

#### 运行态状态

`workflow_run.status`：

- `pending`
- `running`
- `waiting_manual_confirm`
- `success`
- `failed`
- `cancelled`
- `retrying`

`workflow_instance.status`：

- `active`
- `disabled`

#### 后端必须保证

1. 前端只提交 React Flow 原始 JSON，后端负责转换平台 DSL 和 Eino 编译模型。
2. 发布时必须执行 DAG 校验、节点 Schema 校验、字段映射校验、幂等键校验。
3. 已发布版本不可变，变更只能生成新版本。
4. 任务归档后，`workflow_instance` 立即停用，不再消费新事件。
5. `manual_task_id` 接口必须反查 `task_id` 后再做任务权限校验。

#### 定义归属与可见性

1. 工作流定义统一分为 `platform_blueprint` 与 `task_private` 两类。
2. `platform_blueprint` 由平台预置并发布，允许任务内查看、直接绑定已发布版本，或复制为任务私有草稿。
3. `task_private` 必须绑定 `owner_task_id`，只允许同一任务下负责人访问和发布。
4. `GET /api/v1/workflow-definitions` 默认返回平台内置蓝图与当前任务可见的私有定义，必须通过 `task_id` 或等价上下文过滤。
5. `workflow_instance` 只允许绑定两类已发布版本：平台内置蓝图发布版本，或当前任务下 `task_private` 的发布版本。
6. 平台内置蓝图不允许在原版本上直接编辑；任务侧如需调整，必须先复制为 `task_private` 草稿再发布。

#### 创建与更新契约

1. `POST /api/v1/workflow-definitions` 的任务侧请求体必须包含 `task_id`、`name`、`react_flow_json`；可选 `description`、`source_definition_id`。
2. 服务端固定推导 `scope_type = task_private`、`owner_task_id = task_id`、`status = draft`；客户端提交 `scope_type`、`owner_task_id`、`current_version_id` 时直接返回 `invalid_argument`。
3. `source_definition_id` 只允许指向已发布的 `platform_blueprint` 或当前任务下可见的 `task_private` 定义；复制后生成新的 `workflow_definition` 与首个草稿版本，不复用原定义 ID。
4. `PUT /api/v1/workflow-definitions/{definition_id}` 只允许更新 `name`、`description`、`react_flow_json` 等草稿字段；禁止修改 `scope_type`、`owner_task_id`、`status`、`current_version_id`。
5. `platform_blueprint` 仅允许通过平台预置或后台运维流程创建，不经任务侧创建 / 更新接口暴露。
6. 创建、更新、发布工作流定义前，`workflow-service` 必须先调用 `auth-center` 检查 `workflow_definition:create`、`workflow_definition:update`、`workflow_definition:publish` 等全局权限，再校验 `owner_task_id` 对应任务的负责人关系。

#### Workflow 触发与幂等规则

事件使用规则：

1. 依赖 `sentiment`、`risk_level`、`relevance`、`needs_manual_review` 等归一化 AI 字段时，必须监听 `content.ai_evaluated.v1`。
2. `content.created` 只允许用于不依赖 AI 归一化结果的流程，如纯入库审计或基础通知。
3. 同一任务下多个计划命中相同 `task_level_dedup_key` 时，任务级事件只允许首个有效命中对外发送一次。

`workflow_run.idempotent_key` 生成规则：

| 触发类型 | 幂等键规则 |
|---|---|
| 事件触发 | `{workflow_instance_id}:{event_id}` |
| 定时触发 | `{workflow_instance_id}:{schedule_window_start}` |
| 手动测试 | `{workflow_instance_id}:{operator_user_id}:{request_id}` |
| 人工重跑 | `{workflow_instance_id}:retry:{parent_run_id}:{retry_count}` |

运行约束：

1. `workflow_run.idempotent_key` 必须建立唯一索引；命中重复键时返回既有 `workflow_run`。
2. 默认同一 `workflow_instance` 串行运行；同一任务并发运行数由配置控制，超过上限进入 `pending` 队列。
3. 节点重试默认最多 3 次，指数退避；只有声明 `retryable = true` 且具备幂等键的节点允许自动重试。
4. 人工确认节点必须配置 `expired_at`、处理角色和超时策略；默认超时策略为 `cancel`。
5. 人工重跑必须新建子 `workflow_run`，通过 `parent_run_id` 关联原运行，不允许覆盖原 `workflow_step_run`。

#### 触发事件统一结构

```json
{
  "event_id": "01HV7K9M2N4P6R8T0V1W2X3Y4Z",
  "event_type": "content.ai_evaluated.v1",
  "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
  "aggregate_type": "content_item",
  "aggregate_id": "01HV7KA1B2C3D4E5F6G7H8J9K0",
  "occurred_at": "2026-04-16T08:01:00+08:00",
  "payload": {},
  "idempotency_key": "event:content.ai_evaluated.v1:01HV7KA1B2C3D4E5F6G7H8J9K0"
}
```

接口：

- `GET /api/v1/workflow-definitions`
- `POST /api/v1/workflow-definitions`
- `PUT /api/v1/workflow-definitions/{definition_id}`
- `POST /api/v1/workflow-definitions/{definition_id}/validate`
- `POST /api/v1/workflow-definitions/{definition_id}/publish`
- `GET /api/v1/workflow-definitions/{definition_id}/versions`
- `GET /api/v1/workflow-node-registry`
- `GET /api/v1/tasks/{task_id}/workflow-instances`
- `POST /api/v1/workflow-instances`
- `PUT /api/v1/workflow-instances/{instance_id}`
- `POST /api/v1/workflow-instances/{instance_id}/enable`
- `POST /api/v1/workflow-instances/{instance_id}/disable`
- `POST /api/v1/workflow-instances/{instance_id}/test-run`
- `GET /api/v1/workflow-runs/{run_id}`
- `POST /api/v1/workflow-runs/{run_id}/retry`
- `POST /api/v1/workflow-runs/{run_id}/cancel`
- `POST /api/v1/workflow-manual-tasks/{manual_task_id}/approve`
- `POST /api/v1/workflow-manual-tasks/{manual_task_id}/reject`

### 5.6 报告导出

#### 核心实体

- `report_job`
- `report_file`

#### 报告任务状态

- `pending`
- `rendering`
- `success`
- `failed`
- `cancelled`
- `expired`

#### 后端必须保证

1. 报告走异步任务，不在请求线程内直接渲染大文件。
2. 创建 `report_job` 时冻结 `as_of_time` 与 `query_scope_json`。
3. 手工生成与工作流生成都必须带幂等键。
4. 下载接口必须先反查 `task_id` 做成员权限校验。
5. 任务归档后历史报告只读保留，可下载未过期文件，但不能再新建。

接口：

- `POST /api/v1/tasks/{task_id}/reports`
- `GET /api/v1/tasks/{task_id}/reports`
- `GET /api/v1/reports/{report_job_id}`
- `POST /api/v1/reports/{report_job_id}/retry`
- `GET /api/v1/report-files/{report_file_id}/download`

### 5.7 数据分析（后续参考）

一期继续按原文暂缓，不纳入正式交付、排期和验收；`analysis-service` 不作为必须部署服务。

为保留原文沉淀，后续若重启该能力，可继续沿用以下参考接口：

- `GET /api/v1/tasks/{task_id}/analysis/session`
- `POST /api/v1/tasks/{task_id}/analysis/messages`
- `POST /api/v1/tasks/{task_id}/analysis/messages/{message_id}/cancel`
- `POST /api/v1/tasks/{task_id}/analysis/session/reset`

分析消息状态后续参考值：

- `processing`
- `success`
- `failed`
- `cancelled`

### 5.8 核心业务闭环摘要

任务建立到处置闭环：

```text
资源配置维护
  ├─ 模板管理
  └─ 定向数据源
        ↓
创建任务
        ↓
配置监测计划
        ↓
下发采集请求到爬虫系统
        ↓
原始数据回传与入库
        ↓
AI 判断 / 人工修正 / 星标 / 补录
        ↓
React Flow 编排工作流
        ↓
Eino 编译并固化工作流版本
        ↓
挂载任务级工作流实例
        ↓
触发运行
        ↓
报告导出
```

任务归档闭环：

```text
任务归档
  ├─ task.status = archived
  ├─ 监测计划全部停用
  ├─ 工作流实例全部停用
  ├─ 在途 Workflow / 报告 / 人工确认按 archive barrier 收口
  └─ 历史数据继续可查
```

---

## 6. 数据模型落地摘要

| 模块 | 关键表 | 必备字段 |
|---|---|---|
| 任务 | `task` | `status`、`input_template_version_id`、`owner_user_id` |
| 成员 | `task_member` | `task_id`、`user_id`、`role` |
| 监测计划 | `monitor_plan` | `task_id`、`platform`、`monitor_type`、`status`、`plan_version` |
| 采集下发 | `crawler_dispatch_record` | `dispatch_id`、`dispatch_status`、`idempotency_key`、`retry_count` |
| 采集接收 | `crawler_ingest_record` | `event_id`、`dispatch_id`、`ingest_status`、`dedup_key`、`ignored_reason` |
| 内容主表 | `content_item` | `task_id`、`task_level_dedup_key`、`lifecycle_status`、`raw_payload` |
| AI 结果 | `content_ai_result` | `judgement_type_code`、`judgement_value_code`、`result_status`、`locked_by_manual` |
| 工作流定义 | `workflow_definition` | `status`、`current_version_id`、`scope_type`、`owner_task_id` |
| 工作流版本 | `workflow_version` | `definition_id`、`version_no`、`react_flow_json`、`dsl_json`、`node_registry_version` |
| 工作流实例 | `workflow_instance` | `task_id`、`workflow_version_id`、`status` |
| 工作流运行 | `workflow_run` | `status`、`idempotent_key`、`parent_run_id`、`retry_count` |
| 模板 | `template_version` | `template_id`、`version_no`、`status`、`schema_json`、`style_json` |
| 定向数据源 | `source_target` | `platform`、`normalized_url`、`status`、`last_validate_status` |
| 报告 | `report_job` | `task_id`、`output_template_version_id`、`status`、`as_of_time`、`query_scope_json` |

统一要求：

1. 事务主库统一 PostgreSQL。
2. 搜索与聚合统一 OpenSearch。
3. 短生命周期状态统一 Redis。
4. 异步事件统一 Kafka。
5. 业务数据与 Outbox 必须同事务提交。

---

## 7. 外部系统接口契约

### 7.1 `auth-center`

对前端经网关暴露：

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/users`
- `GET /api/v1/auth/users/{id}`

对服务内部提供：

- `POST /api/auth/permission/check`
- `POST /api/auth/permission/check-batch`

单权限检查请求示例：

```json
{
  "user_id": "usr_90001",
  "permission_code": "workflow_definition:create",
  "role_code": "admin"
}
```

响应示例：

```json
{
  "has_permission": true
}
```

批量权限检查请求示例：

```json
{
  "user_id": "usr_90001",
  "permissions": [
    "workflow_definition:create",
    "workflow_definition:publish",
    "workflow_instance:bind"
  ],
  "role_code": "admin"
}
```

响应示例：

```json
{
  "results": {
    "workflow_definition:create": true,
    "workflow_definition:publish": true,
    "workflow_instance:bind": false
  }
}
```

补充约束：

1. `auth-center` 返回的 `user_id` 可能是数值或字符串，业务库统一按字符串持久化。
2. 模块间若带“当前用户语义”，调用方只传 `operator_user_id`、`operator_role`、`request_id` 和业务参数；接收方如需判断权限，必须自行回查 `auth-center`。

### 7.2 标签系统

接口：

- `GET /api/v1/tags/query`
- `POST /api/v1/tagging/receive`
- `POST /api/v1/tagging/batch-result`

标签查询响应示例：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "total": 100,
    "page": 1,
    "page_size": 20,
    "list": [
      {
        "tag_type_id": 1,
        "tag_type_name": "情感标签",
        "tag_group_id": 1,
        "tag_group_name": "通用",
        "tag_value_id": 3,
        "tag_value_name": "负面",
        "description": "明确表达批评、不满等消极情感"
      }
    ]
  }
}
```

要求：

1. 标签字典查询由后端调用，前端不直连。
2. 业务平台只消费结果，不管理标签主数据。
3. 签名头 `X-Signature`、`X-Timestamp`、`X-Nonce`、`X-Protocol-Version` 不得擅自改名。

`POST /api/v1/tagging/receive` 请求头：

```http
Content-Type: application/json
Authorization: Bearer {service_token}
X-App-Id: ai_rule_engine
X-Timestamp: 1705315800
X-Signature: sha256=abc123...
X-Nonce: random_string_123
X-Protocol-Version: 1.0
```

请求体关键字段：

```json
{
  "protocol_version": "1.0",
  "message_id": "msg_1234567890_abcdef",
  "message_type": "DATA_PROCESSED",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": {
    "system": "ai_rule_engine",
    "instance_id": "engine-001",
    "workflow_id": "sentiment_analysis_pipeline",
    "execution_id": "exec_123456"
  },
  "payload": {
    "public_opinion": {
      "id": "wb_12345",
      "platform": "weibo",
      "platform_data_id": "1234567890",
      "content": "这个产品质量太差了，售后服务也不好"
    },
    "ai_analysis": {
      "sentiment": {
        "label": "negative",
        "confidence": 0.92
      }
    },
    "suggested_tags": [
      {
        "tag_type": "情感标签",
        "tag_value": "负面",
        "confidence": 0.92
      }
    ]
  },
  "signature": "sha256=..."
}
```

响应示例：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "received": true,
    "batch_id": "batch_123456",
    "estimated_processing_time_ms": 100
  }
}
```

补充约束：

1. `batch-result` 由标签系统异步回调，业务平台只消费其结果体，不主动发起该调用。
2. 若外部返回 `tag_value_id` 或 `tag_value_name`，由 `data-service` 映射为本地筛选字段，并保留原始标签元数据。

---

## 8. 核心 API 样例

### 8.1 创建任务

`POST /api/v1/tasks`

请求：

```json
{
  "name": "XX品牌春季新品舆情监测",
  "biz_line": "消费品",
  "description": "监测新品发布期微博、小红书与新闻端舆情变化",
  "input_template_version_id": "01HV7K5D4E6F8G9H0J1K2M3N4P"
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_task_create_001",
  "timestamp": "2026-04-16T14:00:00+08:00",
  "data": {
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "name": "XX品牌春季新品舆情监测",
    "status": "draft",
    "owner_user_id": "usr_90001",
    "input_template_version_id": "01HV7K5D4E6F8G9H0J1K2M3N4P",
    "created_at": "2026-04-16T14:00:00+08:00"
  }
}
```

### 8.2 保存信息配置

`POST /api/v1/tasks/{task_id}/info`

请求：

```json
{
  "form_data": {
    "subject_name": "XX品牌",
    "campaign_name": "春季新品发布",
    "monitor_keywords": ["XX品牌", "XX新品", "XX发布会"],
    "project_background": "重点关注新品口碑、售后投诉与达人测评反馈"
  }
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_task_info_001",
  "timestamp": "2026-04-16T14:05:00+08:00",
  "data": {
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "saved": true,
    "form_version": 3,
    "updated_at": "2026-04-16T14:05:00+08:00"
  }
}
```

### 8.3 创建监测计划

`POST /api/v1/tasks/{task_id}/plans`

请求：

```json
{
  "platform": "weibo",
  "monitor_type": "keyword",
  "keywords": ["XX品牌", "XX新品", "XX发布会"],
  "schedule_mode": "time_range",
  "schedules": [
    {
      "start_time": "08:00",
      "end_time": "12:00",
      "frequency_minutes": 5,
      "fetch_limit": 50
    },
    {
      "start_time": "14:00",
      "end_time": "22:00",
      "frequency_minutes": 10,
      "fetch_limit": 50
    }
  ]
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_plan_create_001",
  "timestamp": "2026-04-16T14:10:00+08:00",
  "data": {
    "plan_id": "01HV7K7V6R8T0V1W2X3Y4Z5A6B",
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "platform": "weibo",
    "monitor_type": "keyword",
    "status": "disabled",
    "schedule_count": 2,
    "source_target_count": 0
  }
}
```

### 8.4 内容列表查询

`GET /api/v1/plans/{plan_id}/contents?page=1&page_size=20&sentiment=negative`

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_content_list_001",
  "timestamp": "2026-04-16T14:20:00+08:00",
  "data": {
    "total": 2,
    "page": 1,
    "page_size": 20,
    "list": [
      {
        "content_id": "01HV7KA1B2C3D4E5F6G7H8J9K0",
        "title": "XX品牌新品质量问题",
        "platform": "weibo",
        "publish_time": "2026-04-16T13:30:00+08:00",
        "sentiment": "negative",
        "risk_level": "high",
        "starred": true
      }
    ]
  }
}
```

### 8.5 人工修正 AI 判断

`POST /api/v1/contents/{content_id}/manual-revise`

请求：

```json
{
  "items": [
    {
      "judgement_type_code": "sentiment",
      "judgement_value_code": "negative",
      "reason": "内容核心投诉点是质量问题，情绪明显偏负面"
    },
    {
      "judgement_type_code": "risk_level",
      "judgement_value_code": "high",
      "reason": "该内容已被多平台转载，传播速度快"
    }
  ]
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_content_revise_001",
  "timestamp": "2026-04-16T14:15:00+08:00",
  "data": {
    "content_id": "01HV7KA1B2C3D4E5F6G7H8J9K0",
    "manual_revision_id": "01HV7KB2C3D4E5F6G7H8J9K0M1",
    "locked_fields": ["sentiment", "risk_level"],
    "updated_at": "2026-04-16T14:15:00+08:00"
  }
}
```

### 8.6 创建自动化实例

`POST /api/v1/workflow-instances`

请求：

```json
{
  "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
  "workflow_definition_id": "01HV7KC3D4E5F6G7H8J9K0M1N2",
  "workflow_version_id": "01HV7KD4E5F6G7H8J9K0M1N2P3",
  "name": "微博负面内容实时反馈",
  "trigger_config": {
    "trigger_type": "event",
    "event": "content.ai_evaluated.v1"
  },
  "resource_bindings": {
    "feedback_template_version_id": "01HV7KE5F6G7H8J9K0M1N2P3Q4",
    "delivery_channel": "wecom_group"
  },
  "manual_confirm": true
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_workflow_create_001",
  "timestamp": "2026-04-16T14:20:00+08:00",
  "data": {
    "instance_id": "01HV7KF6G7H8J9K0M1N2P3Q4R5",
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "workflow_definition_id": "01HV7KC3D4E5F6G7H8J9K0M1N2",
    "workflow_version_id": "01HV7KD4E5F6G7H8J9K0M1N2P3",
    "eino_compile_status": "success",
    "status": "disabled",
    "manual_confirm": true,
    "created_at": "2026-04-16T14:20:00+08:00"
  }
}
```

### 8.7 添加任务成员

`POST /api/v1/tasks/{task_id}/members`

请求：

```json
{
  "members": [
    {
      "user_id": "usr_91001",
      "role": "participant"
    },
    {
      "user_id": "usr_91002",
      "role": "participant"
    }
  ]
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_member_add_001",
  "timestamp": "2026-04-16T14:30:00+08:00",
  "data": {
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "added_count": 2,
    "member_count": 3
  }
}
```

### 8.8 创建报告导出任务

`POST /api/v1/tasks/{task_id}/reports`

请求：

```json
{
  "output_template_version_id": "01HV7KR1S2T3V4W5X6Y7Z8A9B0",
  "file_types": ["pdf", "word"],
  "title": "XX品牌春季新品舆情报告"
}
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "request_id": "req_report_create_001",
  "timestamp": "2026-04-16T15:00:00+08:00",
  "data": {
    "report_job_id": "01HV7KS2T3V4W5X6Y7Z8A9B0C1",
    "task_id": "01HV7K6H8Q9M2N4P6R8T0V1W2X",
    "status": "pending",
    "output_template_version_id": "01HV7KR1S2T3V4W5X6Y7Z8A9B0",
    "created_at": "2026-04-16T15:00:00+08:00"
  }
}
```

---

## 9. 后端开发顺序与前端交付门槛

### 9.1 推荐顺序

1. 先完成 `api-gateway` 注册、认证透传、统一响应与错误映射。
2. 再完成 `task`、`member`、`template`、`source_target`、`task info`。
3. 再完成 `plan`、`crawler-adapter`、`data-service` 主链路。
4. 再完成 `workflow-service` 与 `ai-service` 联动。
5. 最后完成 `report-service`、审计与收尾。

### 9.2 可以交给前端开发的冻结点

后端具备以下条件后，前端即可按接口开发，不必等待全部服务完成：

1. 任务、信息配置、成员、模板、定向数据源接口已返回稳定 JSON。
2. 监测计划创建 / 查询、内容列表 / 详情 / 人工修正接口已可用。
3. 工作流节点注册表、定义、实例、运行记录接口已冻结字段。
4. 报告创建 / 查询 / 下载接口已冻结字段。

### 9.3 联调验收清单

1. 所有 `/api/v1/*` 响应都包含 `code`、`message`、`request_id`、`timestamp`、`data`。
2. 分页接口都使用 `total`、`page`、`page_size`、`list`。
3. 所有状态枚举与本文一致。
4. 权限不足统一返回 403，不用 200 包业务失败。
5. 幂等冲突统一使用 409 / `40901`。
6. 前端需要的筛选枚举均由后端稳定输出或透传标签字典，不要求前端自维护映射。

### 9.4 实施排期与风险控制

建议继续沿用原文实施节奏：

1. Sprint 1：任务列表、信息配置、输入规范模板。
2. Sprint 2：监测计划、定向数据源、数据概览基础版。
3. Sprint 3：React Flow 工作流设计器、Eino 工作流发布校验与运行、运行记录与人工确认。
4. Sprint 4：报告导出、人员管理、审计与稳定性收尾。

风险控制继续遵循原文：

1. Go 服务可按一期落地策略先合并为少量进程，但 package、proto、数据表和事件边界必须保持清晰。
2. 自动化工具一期只交付内置节点类型、三类内置工作流定义、发布校验、运行记录、人工确认和失败重跑。
3. 数据分析 / AI 对话功能一期暂缓，不建设入口、页面、接口和 `analysis-service` 部署。
4. 若 OpenSearch 联调滞后，内容列表必须先保证 PostgreSQL 基础查询可用。
5. 若 Kafka 联调滞后，开发环境可用本地替代，但联调验收需回到 Kafka 通道。
6. 若 `auth-center`、标签系统或共享 `api-gateway` 排期滞后，只允许使用 mock / contract test 并保持正式契约形状一致。
