# 舆情数据中台 — 爬虫中台 技术设计文档

> 版本：V3.0 | 日期：2026-04-21 | 状态：待评审

---

## 一、项目概述

### 1.1 核心定位

爬虫中台是**舆情数据中台的核心执行引擎**，向上对接业务中台的任务需求，向下管理分布在 Docker 容器中的 Python 爬虫集群，负责任务调度、爬虫生命周期管理、监控与追溯。

### 1.2 与外部服务关系

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           外部服务（已开发完成）                            │
│                                                                            │
│   API Gateway ──── 路由/限流/鉴权 ────► 外部 Auth Center                   │
│       │                                       │                            │
│       │                                       │ 权限校验                   │
│       └─────────── 透传 Header ────────────────┘                            │
│                                                                            │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │ HTTP/GRPC
                                 ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         爬虫中台（本文档）                                  │
│                                                                            │
│   HTTP API (:8081)    ── 业务接口，供网关调用                               │
│   GRPC Server (:9090) ── Python SDK 对接                                   │
│                                                                            │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **API Gateway**：外部服务，负责路由、限流、Token 验证、Header 透传
- **Auth Center**：外部服务，负责权限校验，爬虫中台按需调用

### 1.3 技术栈

| 类别 | 选型 | 用途 |
|------|------|------|
| **API 协议** | `connect-go` | 同时支持 gRPC（二进制）和 HTTP+JSON |
| **Protobuf** | `buf` + `protoc-gen-go` | API 定义、代码生成 |
| **ORM** | `ent` (底层 `pgx/v5`) | 类型安全查询、自动迁移 |
| **ID 生成** | `oklog/ulid` | 全局唯一、按时间排序 |
| **HTTP** | `net/http` (标准库) | connect-go 底层 |
| **配置** | `koanf` | 显式依赖注入，YAML + env |
| **日志** | `log/slog` (标准库) | 结构化 JSON 日志 |
| **链路追踪** | `opentelemetry-go` | OTLP exporter |
| **Metrics** | `opentelemetry-go` + Prometheus | 请求延迟、错误率 |
| **数据库迁移** | `golang-migrate` | 版本化 SQL 迁移 |
| **Redis** | `go-redis/v9` | 缓存、事件流、限流 |
| **测试** | `testify` + `gomock` | 断言、Mock |


---

## 二、业务层设计

### 2.1 业务实体详细定义

#### Task（业务任务）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 任务唯一标识 |
| task_no | string | 是 | - | 任务编号，格式 TASK-YYYYMMDD-NNNN |
| tenant_id | string | 是 | - | 租户ID |
| biz_id | string | 是 | - | 业务线ID |
| name | string | 是 | - | 任务名称 |
| task_type | string | 是 | - | 任务类型：hotsearch/group_post/user_profile/keyword_search/topic |
| priority | int | 是 | 5 | 优先级：1-9 |
| platform | string | 是 | - | 目标平台：weibo/douyin/xiaohongshu 等 |
| monitor_type | string | 是 | - | 监控类型：trending/hot/topics 等 |
| keywords | JSON | 否 | [] | 关键词列表 |
| config | JSON | 否 | {} | 扩展配置参数 |
| status | string | 是 | pending | 状态：pending/running/partial/completed/failed/cancelled |
| subtask_count | int | 是 | 0 | 子任务总数 |
| completed_count | int | 是 | 0 | 已完成子任务数 |
| failed_count | int | 是 | 0 | 失败子任务数 |
| start_time | datetime | 是 | - | 计划开始时间 |
| end_time | datetime | 是 | - | 计划结束时间 |
| actual_start_time | datetime | 否 | - | 实际开始时间 |
| actual_end_time | datetime | 否 | - | 实际结束时间 |
| error_message | string | 否 | - | 错误信息 |
| created_by | string | 是 | - | 创建者 |
| created_at | datetime | 是 | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

#### Subtask（子任务）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 子任务唯一标识 |
| subtask_no | string | 是 | - | 子任务编号，格式 SUB-YYYYMMDD-NNNN-NN |
| task_id | string | 是 | - | 父任务ID |
| task_type | string | 是 | - | 继承自父任务 |
| priority | int | 是 | inherit | 优先级：1-9 |
| platform | string | 是 | - | 目标平台 |
| monitor_type | string | 是 | - | 监控类型 |
| target_id | string | 否 | - | 采集目标ID |
| target_url | string | 否 | - | 采集目标URL |
| execution_params | JSON | 否 | {} | 执行参数：超时时间/筛选条件等 |
| resource_pool_id | string | 否 | - | 关联资源池ID |
| crawler_id | string | 否 | - | 分配的爬虫ID |
| xpath_rule_id | string | 否 | - | 使用的XPath规则ID |
| status | string | 是 | pending | 状态：pending/running/success/failed/dead_letter |
| retry_count | int | 是 | 0 | 当前重试次数 |
| max_retries | int | 是 | 3 | 最大重试次数 |
| timeout_seconds | int | 是 | 300 | 超时时间(秒) |
| deadline | datetime | 是 | - | 截止时间 |
| actual_start_time | datetime | 否 | - | 实际开始时间 |
| actual_end_time | datetime | 否 | - | 实际结束时间 |
| error_message | string | 否 | - | 错误信息 |
| dead_letter_reason | string | 否 | - | 死信原因 |
| result_data | JSON | 否 | - | 采集结果数据 |
| created_at | datetime | 是 | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

#### Crawler（爬虫实例）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 爬虫实例唯一标识 |
| name | string | 是 | - | 爬虫实例名称 |
| resource_pool_id | string | 否 | - | 所属资源池ID |
| platforms | JSON | 是 | [] | 支持的平台列表 |
| capabilities | JSON | 是 | [] | 能力描述列表 |
| tags | JSON | 否 | [] | 标签：high_performance/batch/scrapy 等 |
| status | string | 是 | offline | 状态：online/offline/banned |
| heartbeat_interval | int | 是 | 30 | 心跳间隔(秒) |
| last_heartbeat | datetime | 否 | - | 最后心跳时间 |
| consecutive_failures | int | 是 | 0 | 连续失败次数 |
| max_consecutive_failures | int | 是 | 5 | 最大连续失败次数 |
| current_load | int | 是 | 0 | 当前负载(正在执行的任务数) |
| max_load | int | 是 | 10 | 最大负载 |
| ip_address | string | 否 | - | IP地址 |
| grpc_endpoint | string | 是 | - | GRPC端点地址 |
| version | string | 否 | - | SDK版本 |
| registered_at | datetime | 是 | CURRENT_TIMESTAMP | 注册时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

#### ResourcePool（资源池）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 资源池唯一标识 |
| name | string | 是 | - | 资源池名称 |
| platform | string | 是 | - | 关联平台 |
| resource_type | string | 是 | - | 资源类型：token/cookie/account/proxy |
| capacity | int | 是 | 0 | 资源总容量 |
| used_count | int | 是 | 0 | 已使用数量 |
| reserved_count | int | 是 | 0 | 预留数量 |
| priority | int | 是 | 1 | 优先级(越大越优先) |
| resources | JSON | 否 | [] | 资源详情列表 |
| rotation_strategy | string | 是 | round_robin | 轮询策略：round_robin/random/priority |
| status | string | 是 | active | 状态：active/inactive/depleted/maintaining |
| health_check_enabled | bool | 是 | true | 健康检查启用状态 |
| health_check_interval | int | 是 | 60 | 健康检查间隔(秒) |
| metadata | JSON | 否 | {} | 扩展元数据 |
| created_at | datetime | 是 | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

#### XPathRule（XPath 规则）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 规则唯一标识 |
| name | string | 是 | - | 规则名称 |
| platform | string | 是 | - | 适用平台 |
| rule_type | string | 是 | - | 规则类型：post/user/comment/reply/topic/hotsearch |
| xpath_expression | string | 是 | - | XPath表达式 |
| field_mapping | JSON | 是 | - | 字段映射配置 |
| result_processor | JSON | 否 | - | 结果处理器配置 |
| version | int | 是 | 1 | 版本号 |
| is_default | bool | 是 | false | 是否默认规则 |
| test_data | JSON | 否 | - | 测试数据 |
| test_result | JSON | 否 | - | 测试结果 |
| status | string | 是 | active | 状态：active/testing/deprecated |
| effectiveness_score | float | 是 | 0.0 | 有效率评分 |
| last_used_at | datetime | 否 | - | 最后使用时间 |
| created_by | string | 是 | - | 创建者 |
| created_at | datetime | 是 | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

#### AlertConfig（告警配置）

| 字段名 | 类型 | 必填 | 默认值 | 说明 |
|--------|------|------|--------|------|
| id | string (ULID) | 是 | 自动生成 | 配置唯一标识 |
| name | string | 是 | - | 告警名称 |
| tenant_id | string | 是 | - | 租户ID |
| task_id | string | 否 | - | 关联任务ID(可选) |
| resource_pool_id | string | 否 | - | 关联资源池ID |
| alert_type | string | 是 | - | 告警类型 |
| alert_level | string | 是 | warning | 告警级别：critical/high/warning/info |
| conditions | JSON | 是 | - | 触发条件配置 |
| thresholds | JSON | 否 | - | 阈值配置 |
| actions | JSON | 是 | - | 通知动作配置 |
| notification_channels | JSON | 是 | - | 通知渠道：webhook/email/sms/dingtalk |
| notification_recipients | JSON | 否 | - | 通知接收人列表 |
| cooldown_seconds | int | 是 | 300 | 冷却时间(秒) |
| last_triggered_at | datetime | 否 | - | 最后触发时间 |
| trigger_count | int | 是 | 0 | 触发次数 |
| max_trigger_per_period | int | 是 | 10 | 周期内最大触发次数 |
| enabled | bool | 是 | true | 是否启用 |
| created_by | string | 是 | - | 创建者 |
| created_at | datetime | 是 | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | datetime | 是 | CURRENT_TIMESTAMP | 更新时间 |

### 2.2 状态机定义

#### Task 状态机

| 当前状态 | 触发条件 | 目标状态 |
|----------|----------|----------|
| pending | 开始执行第一个 Subtask | running |
| running | 所有 Subtask 执行完成且成功 | completed |
| running | 所有 Subtask 执行完成且存在失败 | partial |
| running | 所有 Subtask 执行失败 | failed |
| running | 用户主动取消 / 全部 Subtask 被取消 | cancelled |
| pending/running | 用户主动取消 | cancelled |
| running | 执行超时且无法恢复 | failed |
| failed | 可重试 | pending (新任务) |

**状态说明**：
- partial：completed_count > 0 AND failed_count > 0 AND completed_count + failed_count = subtask_count
- cancelled：不允许再启动执行
- failed：可重试，会创建新的 Task 实例

#### Subtask 状态机

| 当前状态 | 触发条件 | 目标状态 |
|----------|----------|----------|
| pending | Scheduler 派发给 Crawler 执行 | running |
| running | Crawler 上报执行成功 | success |
| running | Crawler 上报执行失败，重试次数 < max_retries | pending (重试) |
| running | Crawler 上报执行失败，重试次数 >= max_retries | failed |
| running | 执行超时 | pending (重试) 或 dead_letter |
| pending | 用户主动取消 | cancelled |
| pending/running | 超过 deadline 未完成 | dead_letter |

**死信条件**：
- 重试次数耗尽仍失败
- deadline 超时
- Crawler 连续失败超过阈值被禁用
- 资源池资源耗尽无法重新分配

#### Crawler 状态机

| 当前状态 | 触发条件 | 目标状态 |
|----------|----------|----------|
| offline | GRPC 注册成功，首次连接 | online |
| online | 正常心跳(心跳间隔内) | online |
| online | 连续失败次数超过 max_consecutive_failures | banned |
| online | 心跳超时(超过 heartbeat_interval*2 未收到心跳) | offline |
| online | 用户主动禁用 | offline |
| offline | 重新收到心跳 | online |
| banned | 管理员手动解除封禁 | offline |

**状态说明**：
- online：可接受任务派发
- offline：暂时不可用，可能恢复
- banned：被禁用，通常需要人工介入

### 2.3 任务类型

| task_type | 说明 | 典型 platform | 采集内容 |
|-----------|------|---------------|----------|
| hotsearch | 热搜榜 | weibo/douyin/toutiao | 热搜词/排名/热度值 |
| group_post | 小组帖子 | douyin/xiaohongshu | 帖子内容/评论/点赞 |
| user_profile | 用户主页 | 各大平台 | 用户信息/粉丝/作品 |
| keyword_search | 关键词搜索 | weibo/douyin/toutiao | 搜索结果列表 |
| topic | 话题 | weibo/douyin | 话题下的帖子/讨论 |

### 2.4 优先级与调度权重

| 优先级 | 分值范围 | 调度权重 | 典型场景 |
|--------|----------|----------|----------|
| critical | 7-9 | 100 | 突发事件/紧急舆情 |
| high | 5-6 | 60 | 重要客户/热点事件 |
| default | 2-4 | 30 | 常规采集任务 |
| low | 1 | 10 | 后台数据补充 |

### 2.5 业务流程

#### 任务创建流程

```
业务中台 → 创建 Task → 自动拆分 Subtask → 绑定资源 → 入队调度 → 返回 TaskID
```

**详细步骤**：
1. 请求验证：校验 tenant_id、platform、task_type 必填字段
2. Task 创建：插入 pending 状态的 Task 记录，生成唯一 ULID
3. 规则匹配：根据 platform 和 task_type 查询适用的 XPathRule
4. 智能拆分：
   - hotsearch：按平台榜单类型拆分为单个 Subtask
   - keyword_search：按关键词拆分为多个 Subtask
   - group_post：按小组 ID 拆分为多个 Subtask
5. 资源预分配：查询可用 ResourcePool，按 rotation_strategy 分配
6. Subtask 创建：创建 Subtask 记录，状态为 pending
7. 入队：Subtask 批量写入调度队列
8. 返回：返回 TaskID 和 Subtask 数量统计

#### 任务执行流程

```
Scheduler → 派发 Subtask → SDK 接收 → Crawler 执行 → 结果上报 → 状态更新
```

**详细步骤**：
1. 任务拉取：Scheduler 从队列拉取 pending 状态的 Subtask，按 priority 降序
2. 派发：将 Subtask 通过 GRPC 派发给 SDK
3. 执行：Crawler 执行数据采集，应用 XPathRule 解析页面
4. 结果上报：SDK 接收 Crawler 执行结果，进行初步解析
5. 结果校验：校验数据完整性，去重，格式化
6. 持久化：结果写入数据库/数据仓库
7. 状态更新：更新 Subtask 状态为 success/failed，更新 Task 统计计数
8. 告警检查：检查是否触发告警规则

#### 爬虫注册流程

```
SDK 启动 → GRPC 注册 → 分配资源池 → 创建 Crawler 记录 → 启动心跳 → 离线感知
```

**心跳消息格式**：

```json
{
  "crawler_id": "01ARZ3NDEKTSV4RRFFQ69G5FAV",
  "status": "online",
  "current_load": 3,
  "max_load": 10,
  "consecutive_failures": 0,
  "platforms": ["weibo", "douyin"],
  "capabilities": ["hotsearch", "keyword_search"],
  "timestamp": "2026-04-20T10:30:00Z"
}
```

---

## 三、项目结构

```
crawler-platform/
├── cmd/
│   └── server/
│       └── main.go              # 应用入口
├── internal/
│   ├── domain/                  # L2-Domain（纯 Go，零依赖）
│   │   ├── entity/              # 领域实体
│   │   │   ├── task.go
│   │   │   ├── subtask.go
│   │   │   ├── crawler.go
│   │   │   └── ...
│   │   ├── event/              # 领域事件
│   │   │   ├── task_events.go
│   │   │   └── crawler_events.go
│   │   └── errors.go            # 领域错误码 L2xxx
│   ├── storage/                 # L1-Storage（ent + pgx）
│   │   ├── ent/                # Ent 生成代码
│   │   ├── ent/schema/         # Ent Schema 定义
│   │   ├── repository/         # Repository 接口
│   │   │   ├── task_repository.go
│   │   │   ├── subtask_repository.go
│   │   │   └── crawler_repository.go
│   │   ├── redis/              # go-redis/v9 封装
│   │   └── outbox.go            # 事务性 Outbox
│   ├── service/                 # L4-Service（业务编排）
│   │   ├── task_service.go
│   │   ├── crawler_service.go
│   │   ├── scheduler_service.go
│   │   └── interfaces.go       # 插件接口定义
│   ├── auth/                   # L3 鉴权（对接外部 Auth Center）
│   │   ├── client.go          # Auth Center HTTP 客户端
│   │   ├── cache.go           # Redis 缓存
│   │   └── errors.go          # 鉴权错误码 L3xxx
│   ├── gateway/                # L5 网关（HTTP/GRPC Server）
│   │   ├── http/
│   │   │   ├── server.go      # HTTP Server (net/http)
│   │   │   └── middleware/   # 中间件
│   │   └── grpc/
│   │       └── server.go      # GRPC Server (connect)
│   ├── config/                 # koanf 配置
│   ├── logger/                 # slog 日志
│   ├── telemetry/              # OpenTelemetry 初始化
│   └── plugins/                # 插件实现（依赖倒置）
│       ├── notifier/           # 钉钉/飞书通知
│       └── queue/              # Asynq 队列插件
├── api/
│   └── crawler/
│       └── v1/                 # Protobuf/Connect 定义
│           ├── crawler.proto
│           └── gen/            # 生成代码
├── migrations/                  # SQL 迁移文件
├── config/
│   ├── base.yaml
│   ├── development.yaml
│   └── production.yaml
└── Makefile
```

---

## 四、架构规范

### 4.1 5 层架构

```
L5-Gateway → L4-Service → L2-Domain → L1-Storage
                ↑
                │
         L3-Auth (外部 Auth Center)
```

| 层级 | 职责 | 说明 |
|------|------|------|
| **L5-Gateway** | HTTP/GRPC Server | 接收网关转发请求，路由到 Service |
| **L3-Auth** | 鉴权客户端 | 按需调用外部 Auth Center |
| **L4-Service** | 业务编排 | 输入校验、事务边界、插件调度 |
| **L2-Domain** | 领域实体 | 状态机、领域事件，零依赖 |
| **L1-Storage** | 数据持久 | Ent ORM + pgx、Outbox |

### 3.2 Header 约定

API Gateway 透传的 Header：

| Header | 说明 |
|--------|------|
| `X-User-ID` | 用户 ID |
| `X-Username` | 用户名 |
| `X-Role` | 角色 |
| `X-Tenant-ID` | 租户 ID |
| `X-Biz-ID` | 业务线 ID |

---

## 五、错误码规范

### 4.1 错误码格式

`L{layer}{3-digit-code}`

| 层级 | 范围 | 说明 |
|------|------|------|
| L1 | 001-199 | Storage 层错误 |
| L2 | 200-399 | Domain 层错误 |
| L3 | 400-599 | Auth 层错误（Auth Center 调用） |
| L4 | 600-799 | Service 层错误 |
| L5 | 800-999 | Gateway 层错误 |

### 4.2 错误码定义

| 错误码 | 说明 |
|--------|------|
| L1_001 | 数据库连接失败 |
| L1_002 | 唯一约束冲突 |
| L2201 | Task 不存在 |
| L2202 | Subtask 不存在 |
| L2203 | Crawler 不存在 |
| L2204 | 任务状态不允许此操作 |
| L2205 | 超出最大重试次数 |
| L3_401 | 无权限访问该资源 |
| L3_402 | Token 无效/过期 |
| L3_403 | 速率限制超限 |
| L3_404 | Auth Center 不可用（降级放行） |
| L4_601 | 创建任务失败 |
| L4_602 | 拆分任务失败 |
| L4_603 | 调度任务失败 |
| L4_604 | 注册爬虫失败 |
| L4_605 | 上报任务结果失败 |
| L5_801 | 请求参数错误 |
| L5_802 | 内部服务器错误 |
| L5_803 | GRPC 服务不可用 |

### 4.3 错误响应格式

```json
{
  "error": "L3_401",
  "error_description": "无权限访问该资源",
  "details": {
    "required_permission": "task:create"
  }
}
```

---

## 六、配置管理

### 6.1 配置结构

```go
// internal/config/config.go
type Config struct {
    Server     ServerConfig     `koanf:"server"`
    Database   DatabaseConfig   `koanf:"database"`
    Redis      RedisConfig      `koanf:"redis"`
    AuthCenter AuthCenterConfig `koanf:"auth_center"`
    Telemetry  TelemetryConfig  `koanf:"telemetry"`
    Plugins    PluginsConfig    `koanf:"plugins"`
    Worker     WorkerConfig     `koanf:"worker"`
    Queue      QueueConfig      `koanf:"queue"`
}
```

### 6.2 配置项完整定义

#### ServerConfig

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| Port | int | 8081 | HTTP API 端口 |
| GRPCPort | int | 9090 | gRPC 端口 |
| MetricsPort | int | 9091 | Prometheus 端口 |
| PprofPort | int | 9092 | pprof 端口 |
| ReadTimeout | duration | 30s | 读超时 |
| WriteTimeout | duration | 30s | 写超时 |
| IdleTimeout | duration | 120s | 空闲超时 |

#### DatabaseConfig

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| Host | string | localhost | 数据库主机 |
| Port | int | 5432 | 数据库端口 |
| User | string | postgres | 用户名 |
| Password | string | - | 密码 |
| Database | string | crawler_platform | 数据库名 |
| MaxOpenConns | int | 25 | 最大连接数 |
| MaxIdleConns | int | 10 | 最大空闲连接 |
| ConnMaxLifetime | duration | 5m | 连接生命周期 |
| SSLMode | string | disable | SSL 模式 |

#### RedisConfig

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| Host | string | localhost | Redis 主机 |
| Port | int | 6379 | Redis 端口 |
| Password | string | - | 密码 |
| DB | int | 0 | 数据库编号 |
| PoolSize | int | 100 | 连接池大小 |

#### AuthCenterConfig

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| Enabled | bool | true | 是否启用 |
| Endpoint | string | http://auth-center:8080 | 服务地址 |
| Timeout | duration | 5s | 请求超时 |
| CacheEnabled | bool | true | 是否缓存 |
| CacheTTL | duration | 5m | 缓存 TTL |

### 6.3 config.yaml 完整示例

```yaml
server:
  port: 8081
  grpc_port: 9090
  metrics_port: 9091
  pprof_port: 9092
  read_timeout: 30s
  write_timeout: 30s

database:
  host: "localhost"
  port: 5432
  user: "postgres"
  password: "postgres"
  database: "crawler_platform"
  max_open_conns: 25
  max_idle_conns: 10
  conn_max_lifetime: 5m
  ssl_mode: "disable"

redis:
  host: "localhost"
  port: 6379
  password: ""
  db: 0
  pool_size: 100

auth_center:
  enabled: true
  endpoint: "http://auth-center:8080"
  timeout: 5s
  cache_enabled: true
  cache_ttl: 5m

telemetry:
  enabled: true
  service_name: "crawler-platform"
  otlp_endpoint: "http://otel-collector:4317"
  export_ratio: 1.0

plugins:
  queue:
    type: "asynq"
  notifier:
    enabled: true

worker:
  worker_count: 10
  prefetch_count: 10
```

---

## 七、L5-Gateway 层

### 6.1 HTTP Server

基于 `net/http` + `connect-go`，不做鉴权（由 API Gateway 负责）：

```go
// internal/gateway/http/server.go
func NewServer(cfg *config.ServerConfig, logger *slog.Logger) *http.Server {
    mux := http.NewServeMux()

    // 健康检查
    mux.HandleFunc("/health", healthHandler)
    mux.HandleFunc("/health/liveness", livenessHandler)
    mux.HandleFunc("/health/readiness", readinessHandler)

    // connect-go HTTP 路由
    crawlerSvc := &CrawlerHTTPService{taskService: taskSvc}
    v1.RegisterCrawlerServiceHandler(mux, crawlerSvc)

    // 中间件链（不做鉴权，只做通用处理）
    var handler http.Handler = mux
    handler = middleware.Recovery(handler, logger)
    handler = middleware.Logging(handler, logger)
    handler = middleware.RequestID(handler)
    handler = middleware.CORS(handler)

    return &http.Server{
        Addr:         fmt.Sprintf(":%d", cfg.Port),
        Handler:      handler,
        ReadTimeout:  cfg.ReadTimeout,
        WriteTimeout: cfg.WriteTimeout,
    }
}
```

### 6.2 connect-go HTTP Service

```go
// internal/gateway/http/service.go
type CrawlerHTTPService struct {
    taskService    *service.TaskService
    crawlerService *service.CrawlerService
}

func (s *CrawlerHTTPService) CreateTask(
    ctx context.Context,
    req *connect.Request[v1.CreateTaskRequest],
) (*connect.Response[v1.CreateTaskResponse], error) {
    // 从 Header 获取调用者身份（由 API Gateway 透传）
    userID := ctx.Value("user_id").(string)

    task, err := s.taskService.CreateTask(ctx, &service.CreateTaskRequest{
        UserID:      userID,
        TenantID:    req.Msg.TenantId,
        BizID:       req.Msg.BizId,
        Platform:    req.Msg.Platform,
        MonitorType: req.Msg.MonitorType,
        Payload:     req.Msg.Payload,
        Priority:    int(req.Msg.Priority),
    })
    if err != nil {
        return nil, err
    }

    return connect.NewResponse(&v1.CreateTaskResponse{
        TaskId:   task.ID,
        TaskNo:   task.TaskNo,
        Status:   string(task.Status),
    }), nil
}
```

### 6.3 GRPC Server

```go
// internal/gateway/grpc/server.go
import (
    "connectrpc.com/grpc"
    "connectrpc.com/connect"
)

type CrawlerGRPCServer struct {
    UnimplementedCrawlerServiceHandler
    taskService    *service.TaskService
    crawlerService *service.CrawlerService
}

func (s *CrawlerGRPCServer) RegisterCrawler(
    ctx context.Context,
    req *connect.Request[v1.RegisterCrawlerRequest],
) (*connect.Response[v1.RegisterCrawlerResponse], error) {
    crawler, err := s.crawlerService.Register(ctx, &service.RegisterCrawlerRequest{
        CrawlerID:    req.Msg.CrawlerId,
        Name:         req.Msg.Name,
        Platform:     req.Msg.Platform,
        MonitorType:  req.Msg.MonitorType,
        Version:      req.Msg.Version,
        Capabilities: req.Msg.Capabilities,
    })
    if err != nil {
        return nil, err
    }

    return connect.NewResponse(&v1.RegisterCrawlerResponse{
        Success: true,
        Message: "Crawler registered",
    }), nil
}

func (s *CrawlerGRPCServer) SubscribeTasks(
    req *connect.Request[v1.SubscribeTasksRequest],
    stream *connect.ServerStream[v1.Task, error],
) error {
    // Server Streaming：持续推送任务给 SDK
    for {
        select {
        case task := <-s.taskQueue:
            if err := stream.Send(task); err != nil {
                return err
            }
        case <-stream.Context().Done():
            return stream.Context().Err()
        }
    }
}

func (s *CrawlerGRPCServer) TaskStream(
    ctx context.Context,
    stream *connect.BidiStream[v1.CrawlerMessage, v1.PlatformMessage],
) error {
    for {
        msg, err := stream.Receive()
        if err == io.EOF {
            return nil
        }
        if err != nil {
            return err
        }

        switch m := msg.Kind.(type) {
        case *v1.CrawlerMessage_TaskResult:
            err := s.taskService.ReportResult(ctx, m.TaskResult)
        case *v1.CrawlerMessage_Heartbeat:
            err := s.crawlerService.UpdateHeartbeat(ctx, m.Heartbeat.CrawlerId)
        }
    }
}
```

---

## 八、L3-Auth 集成

### 7.1 Auth Center 客户端

按需调用外部 Auth Center 进行权限校验：

```go
// internal/auth/client.go
type AuthClient struct {
    httpClient *http.Client
    baseURL   string
    redis     *redis.Client
    cacheTTL  time.Duration
}

func NewAuthClient(cfg *config.AuthCenterConfig, rdb *redis.Client) *AuthClient {
    return &AuthClient{
        httpClient: &http.Client{
            Timeout: cfg.Timeout,
        },
        baseURL:  cfg.BaseURL,
        redis:    rdb,
        cacheTTL: cfg.CacheTTL,
    }
}

// CheckPermission 单个权限检查
func (c *AuthClient) CheckPermission(ctx context.Context, userID uint64, permCode string) (bool, error) {
    // 1. Redis 缓存查找（5min TTL）
    cacheKey := fmt.Sprintf("perm:%d:%s", userID, permCode)
    cached, err := c.redis.Get(ctx, cacheKey).Result()
    if err == nil {
        return cached == "true", nil
    }
    if err != redis.Nil {
        slog.Warn("auth cache get error", "key", cacheKey, "error", err)
    }

    // 2. 调用 Auth Center
    reqBody := map[string]interface{}{
        "user_id":         userID,
        "permission_code": permCode,
    }

    resp, err := c.httpClient.PostContext(ctx, c.baseURL+"/api/auth/permission/check", reqBody)
    if err != nil {
        // 降级策略：超时默认放行
        if os.IsTimeout(err) {
            slog.Warn("Auth Center timeout, allowing request", "user_id", userID, "perm", permCode)
            return true, nil
        }
        return false, err
    }
    defer resp.Body.Close()

    var result struct {
        HasPermission bool `json:"has_permission"`
    }
    json.NewDecoder(resp.Body).Decode(&result)

    // 3. 写入 Redis 缓存
    c.redis.Set(ctx, cacheKey, strconv.FormatBool(result.HasPermission), c.cacheTTL)

    return result.HasPermission, nil
}

// CheckPermissionBatch 批量权限检查
func (c *AuthClient) CheckPermissionBatch(ctx context.Context, userID uint64, permCodes []string) (map[string]bool, error) {
    reqBody := map[string]interface{}{
        "user_id":     userID,
        "permissions": permCodes,
    }

    resp, err := c.httpClient.PostContext(ctx, c.baseURL+"/api/auth/permission/check-batch", reqBody)
    if err != nil {
        if os.IsTimeout(err) {
            // 降级：批量检查超时，返回全部有权限
            result := make(map[string]bool)
            for _, p := range permCodes {
                result[p] = true
            }
            return result, nil
        }
        return nil, err
    }
    defer resp.Body.Close()

    var result struct {
        Results map[string]bool `json:"results"`
    }
    json.NewDecoder(resp.Body).Decode(&result)

    return result.Results, nil
}
```

### 7.2 Service 层权限校验

Service 层按需调用 Auth Client：

```go
// internal/service/task_service.go
type TaskService struct {
    taskRepo    TaskRepository
    subtaskRepo SubtaskRepository
    queue       QueuePlugin
    notifier    NotifierPlugin
    authClient  *auth.AuthClient
}

func (s *TaskService) CreateTask(ctx context.Context, req *CreateTaskRequest) (*domain.Task, error) {
    // 1. 权限校验（按需调用 Auth Center）
    if s.authClient != nil {
        userID, _ := ctx.Value("user_id").(uint64)
        hasPermission, err := s.authClient.CheckPermission(ctx, userID, "task:create")
        if err != nil {
            slog.Warn("Auth Center unavailable", "error", err)
            // 降级：继续处理
        } else if !hasPermission {
            return nil, domainerror.New("L3_401", "无权限创建任务", nil, nil)
        }
    }

    // 2. 领域校验（L2-Domain）
    task := &domain.Task{
        ID:          ulid.Make().String(),
        TaskNo:      generateTaskNo(),
        TenantID:    req.TenantID,
        BizID:       req.BizID,
        Platform:    req.Platform,
        MonitorType: req.MonitorType,
        Payload:     req.Payload,
        Priority:    req.Priority,
        Status:      domain.TaskStatusPending,
    }

    if err := task.Validate(); err != nil {
        return nil, err
    }

    // 3. 持久化
    if err := s.taskRepo.Create(ctx, task); err != nil {
        return nil, domainerror.New("L4_601", "创建任务失败", nil, err)
    }

    return task, nil
}
```

### 7.3 权限点定义

| 权限点 Code | 说明 | 调用场景 |
|-------------|------|----------|
| `task:create` | 创建任务 | CreateTask |
| `task:query` | 查询任务 | ListTasks, GetTask |
| `task:retry` | 重试任务 | RetryTask |
| `task:cancel` | 取消任务 | CancelTask |
| `crawler:register` | 注册爬虫 | RegisterCrawler (GRPC) |
| `crawler:manage` | 管理爬虫 | UpdateCrawler |
| `crawler:force_stop` | 强制停止爬虫 | ForceStopCrawler |
| `resource:manage` | 管理资源池 | ManageResourcePool |
| `xpath:manage` | 管理 XPath | ManageXRules |
| `alert:configure` | 配置告警 | ConfigureAlert |
| `trace:view` | 查看追溯 | ViewTrace |

**超管权限**：`super_admin` 角色跳过权限校验。

### 7.4 降级策略

```
Auth Center 调用
       │
       ├── 超时 ( > 50ms )
       │     ▼
       │   返回「有权限」(默认放行)
       │     │
       │     └── 记录指标 auth_center_degraded_total{reason="timeout"}
       │
       ├── 连接失败
       │     ▼
       │   返回「有权限」(默认放行)
       │     │
       │     └── 记录指标 auth_center_degraded_total{reason="connect_error"}
       │
       └── 返回错误响应
             ▼
           返回错误，不降级
```

---

## 九、L4-Service 层

### 8.1 服务接口定义

```go
// internal/service/interfaces.go

// TaskRepository 接口（由 L1-Storage 实现）
type TaskRepository interface {
    Create(ctx context.Context, task *domain.Task) error
    GetByID(ctx context.Context, id string) (*domain.Task, error)
    List(ctx context.Context, filter *TaskFilter) ([]*domain.Task, error)
    UpdateStatus(ctx context.Context, id string, status domain.TaskStatus) error
}

// SubtaskRepository 接口
type SubtaskRepository interface {
    CreateBatch(ctx context.Context, subtasks []*domain.Subtask) error
    GetByID(ctx context.Context, id string) (*domain.Subtask, error)
    ListByTaskID(ctx context.Context, taskID string) ([]*domain.Subtask, error)
    UpdateStatus(ctx context.Context, id string, status domain.SubtaskStatus) error
    IncrementRetry(ctx context.Context, id string) error
}

// CrawlerRepository 接口
type CrawlerRepository interface {
    Register(ctx context.Context, crawler *domain.Crawler) error
    GetByID(ctx context.Context, id string) (*domain.Crawler, error)
    List(ctx context.Context, filter *CrawlerFilter) ([]*domain.Crawler, error)
    UpdateStatus(ctx context.Context, id string, status domain.CrawlerStatus) error
    UpdateHeartbeat(ctx context.Context, id string) error
}

// QueuePlugin 接口（由 plugins/queue 实现）
type QueuePlugin interface {
    Enqueue(ctx context.Context, task *asynq.Task) error
    EnqueueMulti(ctx context.Context, tasks []*asynq.Task) error
}

// NotifierPlugin 接口（由 plugins/notifier 实现）
type NotifierPlugin interface {
    SendDingTalk(ctx context.Context, msg *DingTalkMessage) error
    SendFeishu(ctx context.Context, msg *FeishuMessage) error
}
```

### 8.2 TaskService

```go
// internal/service/task_service.go
type TaskService struct {
    taskRepo    TaskRepository
    subtaskRepo SubtaskRepository
    queue       QueuePlugin
    notifier    NotifierPlugin
    authClient  *auth.AuthClient
}

func (s *TaskService) CreateTask(ctx context.Context, req *CreateTaskRequest) (*domain.Task, error) {
    // 权限校验
    if err := s.checkPermission(ctx, req.UserID, "task:create"); err != nil {
        return nil, err
    }

    // 领域校验
    task := &domain.Task{
        ID:          ulid.Make().String(),
        TaskNo:      generateTaskNo(),
        TenantID:    req.TenantID,
        BizID:       req.BizID,
        Platform:    req.Platform,
        MonitorType: req.MonitorType,
        Payload:     req.Payload,
        Priority:    req.Priority,
        Status:      domain.TaskStatusPending,
    }

    if err := task.Validate(); err != nil {
        return nil, err
    }

    // 持久化
    if err := s.taskRepo.Create(ctx, task); err != nil {
        return nil, domainerror.New("L4_601", "创建任务失败", nil, err)
    }

    return task, nil
}

func (s *TaskService) SplitTask(ctx context.Context, taskID string) ([]*domain.Subtask, error) {
    task, err := s.taskRepo.GetByID(ctx, taskID)
    if err != nil {
        return nil, err
    }

    subtasks := task.Split()

    if err := s.subtaskRepo.CreateBatch(ctx, subtasks); err != nil {
        return nil, domainerror.New("L4_602", "拆分任务失败", nil, err)
    }

    for _, st := range subtasks {
        asynqTask := asynq.NewTask("subtask:process", []byte(st.ID))
        if err := s.queue.Enqueue(ctx, asynqTask); err != nil {
            return nil, domainerror.New("L4_603", "调度任务失败", nil, err)
        }
    }

    return subtasks, nil
}

func (s *TaskService) checkPermission(ctx context.Context, userID uint64, permCode string) error {
    if s.authClient == nil {
        return nil
    }

    hasPermission, err := s.authClient.CheckPermission(ctx, userID, permCode)
    if err != nil {
        slog.Warn("Auth Center unavailable", "error", err)
        return nil // 降级放行
    }

    if !hasPermission {
        return domainerror.New("L3_401", "无权限", map[string]any{
            "required_permission": permCode,
        }, nil)
    }

    return nil
}
```

---

## 十、L2-Domain 层

### 10.1 设计原则

- **纯 Go 实现**：零外部依赖，使用 Go 标准库
- **DDD 战术模式**：采用领域驱动设计战术层面最佳实践
- **声明式状态机**：使用 DSL 风格定义状态转换规则
- **事件溯源友好**：所有实体变更通过领域事件体现

### 10.2 领域实体结构

```
internal/domain/
├── entity/           # 领域实体
│   ├── base.go       # 基础接口定义
│   ├── task.go       # Task 实体
│   ├── subtask.go    # Subtask 实体
│   ├── crawler.go    # Crawler 实体
│   ├── resource_pool.go  # ResourcePool 实体
│   ├── xpath_rule.go # XPathRule 实体
│   └── alert_config.go   # AlertConfig 实体
├── event/            # 领域事件
│   ├── task_events.go
│   ├── subtask_events.go
│   ├── crawler_events.go
│   └── ...
└── statemachine/     # 状态机
    ├── task_statemachine.go
    ├── subtask_statemachine.go
    └── crawler_statemachine.go
```

### 10.3 Task 实体

#### 状态定义

```go
const (
    TaskStatusPending   TaskStatus = "pending"
    TaskStatusRunning   TaskStatus = "running"
    TaskStatusPartial   TaskStatus = "partial"
    TaskStatusCompleted TaskStatus = "completed"
    TaskStatusFailed    TaskStatus = "failed"
    TaskStatusCancelled TaskStatus = "cancelled"
)
```

#### 核心方法

| 方法 | 说明 |
|------|------|
| `NewTask(...)` | 工厂方法，创建新任务 |
| `Validate()` | 业务规则验证 |
| `CanTransitionTo(status)` | 检查状态转换合法性 |
| `TransitionTo(status)` | 执行状态转换 |
| `UpdateStats(completed, failed)` | 更新任务统计 |
| `Progress()` | 计算任务进度 |
| `Split()` | 拆分为 Subtask 列表 |

### 10.4 Subtask 实体

#### 状态定义

```go
const (
    SubtaskStatusPending    SubtaskStatus = "pending"
    SubtaskStatusRunning    SubtaskStatus = "running"
    SubtaskStatusSuccess    SubtaskStatus = "success"
    SubtaskStatusFailed     SubtaskStatus = "failed"
    SubtaskStatusDeadLetter SubtaskStatus = "dead_letter"
    SubtaskStatusCancelled  SubtaskStatus = "cancelled"
)
```

#### 核心方法

| 方法 | 说明 |
|------|------|
| `NewSubtask(...)` | 工厂方法 |
| `Validate()` | 业务规则验证 |
| `CanRetry()` | 检查是否可以重试 |
| `MarkAsDeadLetter(reason)` | 标记为死信 |
| `RemainingRetries()` | 剩余重试次数 |

### 10.5 Crawler 实体

#### 状态定义

```go
const (
    CrawlerStatusOnline  CrawlerStatus = "online"
    CrawlerStatusOffline CrawlerStatus = "offline"
    CrawlerStatusBanned  CrawlerStatus = "banned"
)
```

#### 核心方法

| 方法 | 说明 |
|------|------|
| `NewCrawler(...)` | 工厂方法 |
| `IsAvailable()` | 检查是否可用 |
| `UpdateHeartbeat()` | 更新心跳 |
| `RecordFailure()` | 记录失败 |
| `RecordSuccess()` | 记录成功 |
| `SupportsPlatform(platform)` | 检查是否支持平台 |

### 10.6 状态机 DSL

#### Task 状态机规则

```go
// 声明式 DSL 定义

// pending → running: [StartExecution]
// - Guards: field_not_zero:start_time, field_not_zero:platform
// - Actions: set_actual_start_time, increment_version, publish_event:TaskStarted

// pending → cancelled: [Cancel]
// - Actions: set_actual_end_time, publish_event:TaskCancelled

// running → completed: [AllSubtasksSucceeded]
// - Guards: all_subtasks_completed:success
// - Actions: set_actual_end_time, set_completed_count, publish_event:TaskCompleted

// running → failed: [AllSubtasksFailed]
// - Guards: all_subtasks_completed:failed
// - Actions: set_actual_end_time, set_failed_count, publish_event:TaskFailed

// running → partial: [SomeSubtasksFailed]
// - Guards: some_subtasks_completed
// - Actions: update_stats, publish_event:TaskPartialCompleted

// partial → running: [Retry]
// - Guards: has_failed_subtasks
// - Actions: reset_failed_subtasks, publish_event:TaskRetried

// failed → running: [Retry]
// - Guards: can_retry
// - Actions: reset_failed_subtasks, increment_retry_count, publish_event:TaskRetried
```

#### Guards 守卫条件

| Guard | 说明 | 参数 |
|-------|------|------|
| `field_not_zero` | 检查字段 != 零值 | field, value |
| `all_subtasks_completed` | 所有子任务完成 | completed_count + failed_count = subtask_count |
| `some_subtasks_completed` | 部分子任务完成 | completed_count > 0 && failed_count > 0 |
| `has_failed_subtasks` | 存在失败的子任务 | failed_count > 0 |
| `can_retry` | 可以重试 | retry_count < max_retries |

#### Actions 动作

| Action | 说明 |
|--------|------|
| `set_actual_start_time` | 设置实际开始时间 |
| `set_actual_end_time` | 设置实际结束时间 |
| `increment_version` | 版本号 +1 |
| `increment_retry_count` | 重试次数 +1 |
| `update_stats` | 更新统计信息 |
| `publish_event:*` | 发布领域事件 |

### 10.7 领域事件

#### 事件基础结构

```go
type DomainEvent interface {
    EventID() string           // 事件唯一标识 (ULID)
    AggregateType() string     // 聚合根类型
    AggregateID() string       // 聚合根ID
    EventType() string         // 事件类型 (格式: {Entity}{Event}V{版本})
    OccurredAt() time.Time     // 发生时间
    IdempotencyKey() string   // 幂等键
    Version() int64            // 事件版本
    Payload() map[string]interface{}  // 事件载荷
}
```

#### Task 领域事件

| 事件 | 说明 | 关键 Payload |
|------|------|-------------|
| TaskCreatedV1 | 任务创建 | task_id, task_no, tenant_id, name, task_type, priority, platform |
| TaskStartedV1 | 任务开始 | task_id, actual_start_time |
| TaskCompletedV1 | 任务完成 | task_id, subtask_count, completed_count, duration_seconds |
| TaskFailedV1 | 任务失败 | task_id, error_message |
| TaskCancelledV1 | 任务取消 | task_id, cancelled_at |
| TaskPartialCompletedV1 | 部分完成 | task_id, completed_count, failed_count |

#### Subtask 领域事件

| 事件 | 说明 | 关键 Payload |
|------|------|-------------|
| SubtaskCreatedV1 | 子任务创建 | subtask_id, task_id, platform, deadline |
| SubtaskStartedV1 | 子任务开始 | subtask_id, crawler_id, actual_start_time |
| SubtaskSucceededV1 | 子任务成功 | subtask_id, result_data, actual_end_time |
| SubtaskFailedV1 | 子任务失败 | subtask_id, error_message, retry_count |
| SubtaskDeadLetteredV1 | 死信 | subtask_id, dead_letter_reason |
| SubtaskCancelledV1 | 取消 | subtask_id, cancelled_at |

#### Crawler 领域事件

| 事件 | 说明 | 关键 Payload |
|------|------|-------------|
| CrawlerOnlineV1 | 上线 | crawler_id, platforms, grpc_endpoint, online_at |
| CrawlerOfflineV1 | 下线 | crawler_id, offline_at, current_load |
| CrawlerBannedV1 | 被禁 | crawler_id, reason, consecutive_failures |
| CrawlerHeartbeatV1 | 心跳 | crawler_id, current_load, heartbeat_at |

### 10.8 幂等键规则

幂等键格式: `{aggregate_id}:{event_type}:{version}`

| 事件类型 | 幂等键示例 |
|----------|------------|
| TaskCreated | `01ARZ3NDEKTSV4RRFFQ69G5FAV:TaskCreated:1` |
| SubtaskSucceeded | `01ARZ3NDEKTSV4RRFFQ69G5FBX:SubtaskSucceeded:2` |

---

## 十一、L1-Storage 层

### 11.1 Ent Schema 定义

#### Task Schema

```go
// internal/storage/ent/schema/task.go
func (Task) Fields() []ent.Field {
    return []ent.Field{
        field.String("id").Unique(),
        field.String("task_no").Unique(),
        field.String("tenant_id").Index(),
        field.String("biz_id").Index(),
        field.String("name"),
        field.String("task_type"),
        field.Int("priority").Default(5),
        field.String("platform"),
        field.String("monitor_type"),
        field.JSON("keywords", []string{}),
        field.JSON("config", map[string]interface{}{}),
        field.String("status").Default("pending"),
        field.Int("subtask_count").Default(0),
        field.Int("completed_count").Default(0),
        field.Int("failed_count").Default(0),
        field.Time("start_time"),
        field.Time("end_time"),
        field.Time("actual_start_time"),
        field.Time("actual_end_time"),
        field.String("error_message"),
        field.String("created_by"),
        field.Time("created_at"),
        field.Time("updated_at"),
    }
}

func (Task) Indexes() []ent.Index {
    return []ent.Index{
        index.Fields("tenant_id", "biz_id"),
        index.Fields("status", "priority"),
        index.Fields("platform", "monitor_type"),
        index.Fields("created_at"),
    }
}
```

#### Subtask Schema

```go
// internal/storage/ent/schema/subtask.go
func (Subtask) Fields() []ent.Field {
    return []ent.Field{
        field.String("id").Unique(),
        field.String("subtask_no"),
        field.String("task_id").Index(),
        field.String("task_type"),
        field.Int("priority").Default(5),
        field.String("platform"),
        field.String("monitor_type"),
        field.String("target_id"),
        field.String("target_url"),
        field.JSON("execution_params", map[string]interface{}{}),
        field.String("resource_pool_id"),
        field.String("crawler_id"),
        field.String("xpath_rule_id"),
        field.String("status").Default("pending"),
        field.Int("retry_count").Default(0),
        field.Int("max_retries").Default(3),
        field.Int("timeout_seconds").Default(300),
        field.Time("deadline"),
        field.Time("actual_start_time"),
        field.Time("actual_end_time"),
        field.String("error_message"),
        field.String("dead_letter_reason"),
        field.JSON("result_data", map[string]interface{}{}),
        field.Time("created_at"),
        field.Time("updated_at"),
    }
}
```

#### Crawler Schema

```go
// internal/storage/ent/schema/crawler.go
func (Crawler) Fields() []ent.Field {
    return []ent.Field{
        field.String("id").Unique(),
        field.String("name"),
        field.String("resource_pool_id"),
        field.JSON("platforms", []string{}),
        field.JSON("capabilities", []string{}),
        field.JSON("tags", []string{}),
        field.String("status").Default("offline"),
        field.Int("heartbeat_interval").Default(30),
        field.Time("last_heartbeat"),
        field.Int("consecutive_failures").Default(0),
        field.Int("max_consecutive_failures").Default(5),
        field.Int("current_load").Default(0),
        field.Int("max_load").Default(10),
        field.String("ip_address"),
        field.String("grpc_endpoint"),
        field.String("version"),
        field.Time("registered_at"),
        field.Time("updated_at"),
    }
}
```

### 11.2 数据库 Migration

#### tasks 表

```sql
-- migrations/001_create_tasks_table.sql
CREATE TABLE tasks (
    id VARCHAR(26) PRIMARY KEY,
    task_no VARCHAR(32) UNIQUE NOT NULL,
    tenant_id VARCHAR(26) NOT NULL,
    biz_id VARCHAR(26) NOT NULL,
    name VARCHAR(255) NOT NULL,
    task_type VARCHAR(32) NOT NULL,
    priority INT DEFAULT 5,
    platform VARCHAR(64) NOT NULL,
    monitor_type VARCHAR(64),
    keywords JSONB DEFAULT '[]',
    config JSONB DEFAULT '{}',
    status VARCHAR(32) DEFAULT 'pending',
    subtask_count INT DEFAULT 0,
    completed_count INT DEFAULT 0,
    failed_count INT DEFAULT 0,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start_time TIMESTAMP WITH TIME ZONE,
    actual_end_time TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_by VARCHAR(128) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tasks_tenant_id ON tasks(tenant_id);
CREATE INDEX idx_tasks_tenant_biz ON tasks(tenant_id, biz_id);
CREATE INDEX idx_tasks_status_priority ON tasks(status, priority);
CREATE INDEX idx_tasks_platform_monitor ON tasks(platform, monitor_type);
CREATE INDEX idx_tasks_created_at ON tasks(created_at DESC);

-- 部分索引：pending 状态
CREATE INDEX idx_tasks_pending ON tasks(created_at DESC) WHERE status = 'pending';
```

#### subtasks 表

```sql
-- migrations/002_create_subtasks_table.sql
CREATE TABLE subtasks (
    id VARCHAR(26) PRIMARY KEY,
    subtask_no VARCHAR(32) NOT NULL,
    task_id VARCHAR(26) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    task_type VARCHAR(32) NOT NULL,
    priority INT DEFAULT 5,
    platform VARCHAR(64) NOT NULL,
    monitor_type VARCHAR(64),
    target_id VARCHAR(255),
    target_url TEXT,
    execution_params JSONB DEFAULT '{}',
    resource_pool_id VARCHAR(26),
    crawler_id VARCHAR(26),
    xpath_rule_id VARCHAR(26),
    status VARCHAR(32) DEFAULT 'pending',
    retry_count INT DEFAULT 0,
    max_retries INT DEFAULT 3,
    timeout_seconds INT DEFAULT 300,
    deadline TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start_time TIMESTAMP WITH TIME ZONE,
    actual_end_time TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    dead_letter_reason VARCHAR(255),
    result_data JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_subtasks_task_id ON subtasks(task_id);
CREATE INDEX idx_subtasks_status ON subtasks(status);
CREATE INDEX idx_subtasks_crawler_id ON subtasks(crawler_id);
CREATE INDEX idx_subtasks_deadline ON subtasks(deadline) WHERE status = 'pending';
CREATE INDEX idx_subtasks_dead_letter ON subtasks(status) WHERE status = 'dead_letter';
```

#### crawlers 表

```sql
-- migrations/003_create_crawlers_table.sql
CREATE TABLE crawlers (
    id VARCHAR(26) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    resource_pool_id VARCHAR(26),
    platforms JSONB NOT NULL DEFAULT '[]',
    capabilities JSONB NOT NULL DEFAULT '[]',
    tags JSONB DEFAULT '[]',
    status VARCHAR(32) DEFAULT 'offline',
    heartbeat_interval INT DEFAULT 30,
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    consecutive_failures INT DEFAULT 0,
    max_consecutive_failures INT DEFAULT 5,
    current_load INT DEFAULT 0,
    max_load INT DEFAULT 10,
    ip_address VARCHAR(45),
    grpc_endpoint VARCHAR(255) NOT NULL,
    version VARCHAR(32),
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- GIN 索引支持 JSONB 数组查询
CREATE INDEX idx_crawlers_platforms ON crawlers USING GIN (platforms);
CREATE INDEX idx_crawlers_capabilities ON crawlers USING GIN (capabilities);
CREATE INDEX idx_crawlers_status ON crawlers(status);
CREATE INDEX idx_crawlers_last_heartbeat ON crawlers(last_heartbeat);
CREATE INDEX idx_crawlers_online ON crawlers(status) WHERE status = 'online';
```

### 11.3 Repository 接口

```go
// internal/storage/repository/task_repository.go
type TaskRepository interface {
    Create(ctx context.Context, task *domain.Task) error
    GetByID(ctx context.Context, id string) (*domain.Task, error)
    GetByTaskNo(ctx context.Context, taskNo string) (*domain.Task, error)
    List(ctx context.Context, filter *TaskFilter) ([]*domain.Task, int, error)
    UpdateStatus(ctx context.Context, id string, status domain.TaskStatus) error
    UpdateStats(ctx context.Context, id string, completed, failed int) error
    IncrementSubtaskCount(ctx context.Context, id string) error
}

// internal/storage/repository/subtask_repository.go
type SubtaskRepository interface {
    Create(ctx context.Context, subtask *domain.Subtask) error
    BatchCreate(ctx context.Context, subtasks []*domain.Subtask) error
    GetByID(ctx context.Context, id string) (*domain.Subtask, error)
    GetBySubtaskNo(ctx context.Context, subtaskNo string) (*domain.Subtask, error)
    ListByTaskID(ctx context.Context, taskID string) ([]*domain.Subtask, error)
    UpdateStatus(ctx context.Context, id string, status domain.SubtaskStatus) error
    UpdateFields(ctx context.Context, id string, fields map[string]interface{}) error
    AssignCrawler(ctx context.Context, subtaskID, crawlerID string) error
    IncrementRetry(ctx context.Context, id string) error
}

// internal/storage/repository/crawler_repository.go
type CrawlerRepository interface {
    Create(ctx context.Context, crawler *domain.Crawler) error
    GetByID(ctx context.Context, id string) (*domain.Crawler, error)
    GetOnlineCrawlers(ctx context.Context) ([]*domain.Crawler, error)
    GetAvailableCrawlersByPlatform(ctx context.Context, platform string) ([]*domain.Crawler, error)
    UpdateHeartbeat(ctx context.Context, id string) error
    UpdateStatus(ctx context.Context, id string, status domain.CrawlerStatus) error
    IncrementLoad(ctx context.Context, id string) error
    DecrementLoad(ctx context.Context, id string) error
    IncrementFailures(ctx context.Context, id string) error
    ResetFailures(ctx context.Context, id string) error
}
```

### 11.4 Outbox 事件表

```sql
-- migrations/007_create_outbox_events_table.sql
CREATE TABLE outbox_events (
    id VARCHAR(26) PRIMARY KEY,
    aggregate_type VARCHAR(64) NOT NULL,
    aggregate_id VARCHAR(26) NOT NULL,
    event_type VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    idempotency_key VARCHAR(255) UNIQUE NOT NULL,
    version INT DEFAULT 1,
    status VARCHAR(32) DEFAULT 'pending',
    retry_count INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_outbox_aggregate ON outbox_events(aggregate_type, aggregate_id);
CREATE INDEX idx_outbox_status ON outbox_events(status) WHERE status = 'pending';
CREATE INDEX idx_outbox_idempotency ON outbox_events(idempotency_key);
```

---

## 十二、API 详细规格

### 12.1 通用说明

**Base URL**: `http://crawler-platform:8081`

**请求头**:
| Header | 类型 | 必填 | 说明 |
|--------|------|------|------|
| Content-Type | string | 是 | application/json |
| X-User-ID | string | 是 | 用户ID（透传） |
| X-Tenant-ID | string | 是 | 租户ID（透传） |
| X-Biz-ID | string | 是 | 业务线ID（透传） |
| X-Request-ID | string | 否 | 请求追踪ID |

**通用响应格式**:
```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "request_id": "01ARZ3NDEKTSV4RRFFQ69G5FAV"
}
```

**通用错误响应**:
```json
{
  "code": 400,
  "error": "L5_801",
  "error_description": "请求参数错误",
  "details": {},
  "request_id": "01ARZ3NDEKTSV4RRFFQ69G5FAV"
}
```

### 12.2 Task 接口

#### POST /api/v1/tasks - 创建任务

**请求体**:
```json
{
  "name": "微博热搜采集",
  "task_type": "hotsearch",
  "platform": "weibo",
  "monitor_type": "trending",
  "priority": 5,
  "keywords": ["疫情", "政策"],
  "start_time": "2026-04-20T00:00:00Z",
  "end_time": "2026-04-21T00:00:00Z",
  "config": {
    "max_results": 100,
    "interval_seconds": 300
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | 是 | 任务名称，最大64字符 |
| task_type | string | 是 | 任务类型 |
| platform | string | 是 | 目标平台 |
| monitor_type | string | 是 | 监控类型 |
| priority | int | 否 | 优先级1-9，默认5 |
| keywords | string[] | 否 | 关键词列表，最多50个 |
| start_time | datetime | 是 | 计划开始时间 |
| end_time | datetime | 是 | 计划结束时间 |
| config | object | 否 | 扩展配置 |

**响应 (201)**:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "id": "01ARZ3NDEKTSV4RRFFQ69G5FAV",
    "task_no": "TASK-20260420-0001",
    "status": "pending",
    "subtask_count": 5
  }
}
```

#### GET /api/v1/tasks - 查询任务列表

**Query 参数**:
| 参数 | 类型 | 说明 |
|------|------|------|
| page | int | 页码，默认1 |
| page_size | int | 每页数量，默认20，最大100 |
| status | string | 任务状态筛选 |
| platform | string | 平台筛选 |
| task_type | string | 任务类型筛选 |

#### GET /api/v1/tasks/{task_id} - 查询任务详情

包含 subtasks 列表。

#### POST /api/v1/tasks/{task_id}/retry - 重试任务

**请求体**:
```json
{
  "failed_only": true,
  "priority": 7
}
```

#### POST /api/v1/tasks/{task_id}/cancel - 取消任务

**请求体**:
```json
{
  "reason": "用户主动取消"
}
```

### 12.3 Crawler 接口

#### GET /api/v1/crawlers - 查询爬虫列表

**Query 参数**:
| 参数 | 类型 | 说明 |
|------|------|------|
| page | int | 页码，默认1 |
| page_size | int | 每页数量，默认20 |
| status | string | 爬虫状态 |
| platform | string | 平台筛选 |

#### GET /api/v1/crawlers/{crawler_id} - 查询爬虫详情

#### PUT /api/v1/crawlers/{crawler_id} - 更新爬虫

**请求体**:
```json
{
  "name": "weibo-crawler-01-updated",
  "max_load": 15,
  "tags": ["high_performance"],
  "heartbeat_interval": 60,
  "status": "online"
}
```

#### POST /api/v1/crawlers/{crawler_id}/force-stop - 强制停止爬虫

**请求体**:
```json
{
  "reason": "检测到异常行为",
  "grace_period_seconds": 5
}
```

### 12.4 ResourcePool 接口

#### GET /api/v1/resource-pools - 查询资源池列表

#### GET /api/v1/resource-pools/{pool_id} - 查询资源池详情

#### POST /api/v1/resource-pools - 创建资源池

```json
{
  "name": "微博Token池",
  "platform": "weibo",
  "resource_type": "token",
  "capacity": 100,
  "priority": 10,
  "rotation_strategy": "round_robin",
  "resources": [{"value": "token_001"}]
}
```

#### PUT /api/v1/resource-pools/{pool_id} - 更新资源池

### 12.5 XPathRule 接口

#### GET /api/v1/xpath-rules - 查询 XPath 规则列表

#### GET /api/v1/xpath-rules/{rule_id} - 查询规则详情

#### POST /api/v1/xpath-rules - 创建规则

```json
{
  "name": "微博热搜规则",
  "platform": "weibo",
  "rule_type": "hotsearch",
  "xpath_expression": "//div[@class='hot-list']//li",
  "field_mapping": {
    "rank": "//span[@class='rank']/text()",
    "keyword": "//a[@class='keyword']/text()"
  },
  "is_default": true
}
```

#### PUT /api/v1/xpath-rules/{rule_id} - 更新规则

#### POST /api/v1/xpath-rules/{rule_id}/test - 测试规则

### 12.6 AlertConfig 接口

#### GET /api/v1/alert-configs - 查询告警配置列表

#### GET /api/v1/alert-configs/{config_id} - 查询告警配置详情

#### POST /api/v1/alert-configs - 创建告警配置

```json
{
  "name": "任务失败告警",
  "alert_type": "task_failure",
  "alert_level": "high",
  "conditions": {
    "failed_count_threshold": 5,
    "time_window_minutes": 30
  },
  "actions": {
    "webhook": "https://example.com/webhook"
  },
  "notification_channels": ["webhook", "dingtalk"],
  "cooldown_seconds": 300,
  "enabled": true
}
```

#### PUT /api/v1/alert-configs/{config_id} - 更新告警配置

### 12.7 健康检查

| 端点 | 用途 |
|------|------|
| GET /health | 服务健康状态 |
| GET /health/liveness | K8s liveness probe |
| GET /health/readiness | K8s readiness probe |

### 12.8 GRPC 接口规格

```protobuf
// api/crawler/v1/crawler.proto
syntax = "proto3";

package crawler.v1;

import "google/protobuf/timestamp.proto";
import "google/protobuf/empty.proto";

// ============================================
// 枚举类型
// ============================================

enum CrawlerStatus {
  CRAWLER_STATUS_UNSPECIFIED = 0;
  CRAWLER_STATUS_ONLINE = 1;
  CRAWLER_STATUS_OFFLINE = 2;
  CRAWLER_STATUS_BANNED = 3;
}

enum TaskStatus {
  TASK_STATUS_UNSPECIFIED = 0;
  TASK_STATUS_PENDING = 1;
  TASK_STATUS_RUNNING = 2;
  TASK_STATUS_SUCCESS = 3;
  TASK_STATUS_FAILED = 4;
  TASK_STATUS_DEAD_LETTER = 5;
  TASK_STATUS_CANCELLED = 6;
}

enum LogLevel {
  LOG_LEVEL_UNSPECIFIED = 0;
  LOG_LEVEL_DEBUG = 1;
  LOG_LEVEL_INFO = 2;
  LOG_LEVEL_WARN = 3;
  LOG_LEVEL_ERROR = 4;
}

enum CommandType {
  COMMAND_TYPE_UNSPECIFIED = 0;
  COMMAND_TYPE_STOP = 1;
  COMMAND_TYPE_PAUSE = 2;
  COMMAND_TYPE_RESUME = 3;
  COMMAND_TYPE_RESTART = 4;
}

// ============================================
// 消息类型
// ============================================

message Crawler {
  string id = 1;
  string name = 2;
  string resource_pool_id = 3;
  repeated string platforms = 4;
  repeated string capabilities = 5;
  repeated string tags = 6;
  CrawlerStatus status = 7;
  int32 heartbeat_interval = 8;
  google.protobuf.Timestamp last_heartbeat = 9;
  int32 consecutive_failures = 10;
  int32 max_consecutive_failures = 11;
  int32 current_load = 12;
  int32 max_load = 13;
  string ip_address = 14;
  string grpc_endpoint = 15;
  string version = 16;
  google.protobuf.Timestamp registered_at = 17;
}

message Task {
  string task_id = 1;
  string subtask_id = 2;
  string task_type = 3;
  string platform = 4;
  string monitor_type = 5;
  int32 priority = 6;
  repeated string keywords = 7;
  map<string, string> xpath_rules = 8;
  map<string, string> tokens = 9;
  google.protobuf.Timestamp deadline = 10;
  map<string, string> execution_params = 11;
  string target_url = 12;
  string target_id = 13;
}

message LogEntry {
  string crawler_id = 1;
  string subtask_id = 2;
  LogLevel level = 3;
  string message = 4;
  map<string, string> metadata = 5;
  google.protobuf.Timestamp timestamp = 6;
}

message ResourceUsage {
  string crawler_id = 1;
  int32 cpu_percent = 2;
  int64 memory_bytes = 3;
  map<string, int32> custom_metrics = 4;
  google.protobuf.Timestamp timestamp = 5;
}

message ControlCommand {
  CommandType type = 1;
  string target_id = 2;
  map<string, string> params = 3;
  google.protobuf.Timestamp issued_at = 4;
  string reason = 5;
}

// ============================================
// 请求/响应
// ============================================

message RegisterCrawlerRequest {
  string crawler_id = 1;
  string name = 2;
  string resource_pool_id = 3;
  repeated string platforms = 4;
  repeated string capabilities = 5;
  repeated string tags = 6;
  int32 heartbeat_interval = 7;
  int32 max_load = 8;
  string ip_address = 9;
  string grpc_endpoint = 10;
  string version = 11;
}

message RegisterCrawlerResponse {
  bool success = 1;
  string message = 2;
  CrawlerStatus initial_status = 3;
  google.protobuf.Timestamp server_time = 4;
}

message SubscribeTasksRequest {
  string crawler_id = 1;
  repeated string platforms = 2;
  repeated string capabilities = 3;
  int32 preferred_count = 4;
}

message TaskResult {
  string subtask_id = 1;
  TaskStatus status = 2;
  bytes result_data = 3;
  string error_message = 4;
  google.protobuf.Timestamp completed_at = 5;
}

message Heartbeat {
  string crawler_id = 1;
  CrawlerStatus status = 2;
  int32 current_load = 3;
  int32 max_load = 4;
  int32 consecutive_failures = 5;
  google.protobuf.Timestamp timestamp = 6;
}

message CrawlerMessage {
  oneof kind {
    TaskResult task_result = 1;
    Heartbeat heartbeat = 2;
    LogEntry log_entry = 3;
    ResourceUsage resource_usage = 4;
  }
}

message PlatformMessage {
  oneof kind {
    Task task = 1;
    ControlCommand control = 2;
  }
}

message UploadLogsRequest {
  repeated LogEntry entries = 1;
}

message UploadLogsResponse {
  bool success = 1;
  int32 received_count = 2;
}

message ReportResourceRequest {
  string crawler_id = 1;
  repeated ResourceUsage resources = 2;
}

message ReportResourceResponse {
  bool success = 1;
  google.protobuf.Timestamp server_time = 2;
}

message ForceControlRequest {
  ControlCommand command = 1;
}

message ForceControlResponse {
  bool success = 1;
  string message = 2;
}

message HealthCheckRequest {
  string crawler_id = 1;
}

message HealthCheckResponse {
  bool healthy = 1;
  string status = 2;
  google.protobuf.Timestamp server_time = 3;
}

// ============================================
// 服务定义
// ============================================

service CrawlerService {
  rpc RegisterCrawler(RegisterCrawlerRequest) returns (RegisterCrawlerResponse);
  rpc SubscribeTasks(SubscribeTasksRequest) returns (stream Task);
  rpc TaskStream(stream CrawlerMessage) returns (stream PlatformMessage);
  rpc UploadLogs(stream UploadLogsRequest) returns (UploadLogsResponse);
  rpc ReportResource(ReportResourceRequest) returns (ReportResourceResponse);
  rpc ForceControl(stream ForceControlRequest) returns (stream ForceControlResponse);
  rpc HealthCheck(HealthCheckRequest) returns (HealthCheckResponse);
}
```

### 12.9 错误码对照表

| HTTP 状态码 | 错误码 | 说明 |
|-------------|--------|------|
| 400 | L5_801 | 请求参数错误 |
| 401 | L3_402 | Token 无效/过期 |
| 403 | L3_401 | 无权限 |
| 404 | L2201 | Task 不存在 |
| 404 | L2202 | Subtask 不存在 |
| 404 | L2203 | Crawler 不存在 |
| 404 | L2206 | ResourcePool 不存在 |
| 404 | L2207 | XPathRule 不存在 |
| 404 | L2208 | AlertConfig 不存在 |
| 409 | L1_002 | 唯一约束冲突 |
| 429 | L3_403 | 速率限制超限 |
| 500 | L5_802 | 内部服务器错误 |
| 503 | L3_404 | Auth Center 不可用 |

---

## 十三、监控与可观测性

### 12.1 Prometheus Metrics

| Metric | 类型 | Labels | 说明 |
|--------|------|--------|------|
| `http_requests_total` | Counter | method, path, status | HTTP 请求总数 |
| `http_request_duration_seconds` | Histogram | method, path | 请求延迟 |
| `subtask_total` | Counter | platform, status | Subtask 总数 |
| `subtask_duration_seconds` | Histogram | platform | 执行延迟 |
| `subtask_queue_depth` | Gauge | queue | 队列积压 |
| `crawler_heartbeat` | Gauge | crawler_id, platform | 爬虫心跳 |
| `auth_center_check_duration` | Histogram | - | Auth Center 调用延迟 |
| `auth_center_degraded_total` | Counter | reason | 降级次数 |

### 12.2 健康检查

```go
func readinessHandler(w http.ResponseWriter, r *http.Request) {
    ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
    defer cancel()

    // 检查 PostgreSQL
    if _, err := db.DB().ExecContext(ctx, "SELECT 1"); err != nil {
        http.Error(w, "database unhealthy", http.StatusServiceUnavailable)
        return
    }

    // 检查 Redis
    if err := rdb.Ping(ctx).Err(); err != nil {
        http.Error(w, "redis unhealthy", http.StatusServiceUnavailable)
        return
    }

    w.WriteHeader(http.StatusOK)
    w.Write([]byte("ok"))
}
```

---

## 十四、入口程序

```go
// cmd/server/main.go
func main() {
    // 1. 加载配置
    cfg := config.MustLoad("config.yaml")

    // 2. 初始化日志
    logger := internalLogger.New(cfg.Telemetry)
    slog.SetDefault(logger)

    // 3. 初始化 OpenTelemetry
    shutdown, err := telemetry.Init(&cfg.Telemetry)
    defer shutdown(context.Background())

    // 4. 初始化 Storage
    storage, err := storage.New(&cfg.Database, &cfg.Redis)
    defer storage.Close()

    // 5. 初始化 Auth Center 客户端
    authClient := auth.NewAuthClient(&cfg.AuthCenter, storage.Redis())

    // 6. 初始化插件
    var queuePlugin service.QueuePlugin = noop.NewNoopQueue()
    if cfg.Plugins.Queue.Enabled {
        queuePlugin = asynq.NewAsynqPlugin(cfg.Plugins.Queue)
    }

    var notifierPlugin service.NotifierPlugin = noop.NewNoopNotifier()
    if cfg.Plugins.Notifier.Enabled {
        notifierPlugin = notifier.NewNotifierPlugin(cfg.Plugins.Notifier)
    }

    // 7. 初始化 Repository
    taskRepo := repository.NewPostgresTaskRepository(storage.Ent())
    subtaskRepo := repository.NewPostgresSubtaskRepository(storage.Ent())
    crawlerRepo := repository.NewPostgresCrawlerRepository(storage.Ent())

    // 8. 初始化 Service 层
    taskService := service.NewTaskService(taskRepo, subtaskRepo, queuePlugin, notifierPlugin, authClient)
    crawlerService := service.NewCrawlerService(crawlerRepo, authClient)

    // 9. 启动 HTTP Server
    httpServer := gateway.NewHTTPServer(&cfg.Server, taskService, crawlerService)
    go httpServer.ListenAndServe()

    // 10. 启动 GRPC Server
    grpcServer := gateway.NewGRPCServer(&cfg.Server, taskService, crawlerService)
    go grpcServer.ListenAndServe()

    // 11. 启动 Metrics Server
    go http.ListenAndServe(fmt.Sprintf(":%d", cfg.Server.MetricsPort), promhttp.Handler())

    // 12. 等待信号
    sig := <-make(chan os.Signal, 1)
    slog.Info("shutting down", "signal", sig)
}
```

---

## 十五、一期待办

### 14.1 一期交付

- [x] 5 层架构（L5/L4/L3/L2/L1）
- [x] HTTP/GRPC Server（connect-go）
- [x] 错误码规范（L1xxx - L5xxx）
- [x] 配置管理（koanf + YAML）
- [x] ent ORM + pgx/v9
- [x] go-redis/v9 缓存
- [x] slog 日志
- [x] OpenTelemetry 可观测性
- [x] Auth Center 客户端集成（按需调用 + 降级）
- [x] Python SDK GRPC 对接
- [x] 任务调度（Asynq）
- [x] 监控（Prometheus）

### 14.2 一期不做

| 功能 | 说明 |
|------|------|
| LLM 接口 | 接口预留 |
| BrowserEmulator | 接口预留 |
| 智能 XPath | 接口预留 |

---

## 十六、Python SDK 接口

### 16.1 CrawlerSDK 主类

```python
class CrawlerSDK:
    def __init__(
        self,
        endpoint: str,
        api_key: str,
        crawler_name: str,
        version: str,
        platform: str = "unknown",
        monitor_types: Optional[List[str]] = None,
        capabilities: Optional[List[str]] = None,
        tags: Optional[List[str]] = None,
        heartbeat_interval: int = 30,
        max_load: int = 10,
    ):
        pass

    def register_crawler(self, crawler: 'BaseCrawler') -> None:
        """注册爬虫实例"""
        pass

    def subscribe_tasks(
        self,
        platforms: Optional[List[str]] = None,
        callback: Optional[Callable[["Task"], "TaskResult"]] = None,
    ) -> None:
        """订阅任务"""
        pass

    def start(self) -> None:
        """启动 SDK"""
        pass

    def stop(self) -> None:
        """停止 SDK"""
        pass
```

### 16.2 BaseCrawler 抽象基类

```python
class BaseCrawler(ABC):
    platform: str = ""
    monitor_type: str = ""
    capabilities: List[str] = []

    @abstractmethod
    def execute(self, task: "Task") -> "TaskResult":
        """执行任务"""
        pass
```

### 16.3 Task 数据类

```python
@dataclass
class Task:
    task_id: str
    subtask_id: str
    task_type: str
    platform: str
    monitor_type: str
    priority: int = 5
    keywords: List[str] = field(default_factory=list)
    xpath_rules: Dict[str, str] = field(default_factory=dict)
    tokens: Dict[str, str] = field(default_factory=dict)
    config: Dict[str, Any] = field(default_factory=dict)
    target_url: Optional[str] = None
    timeout_seconds: int = 300
```

### 16.4 TaskResult 结果类

```python
@dataclass
class TaskResult:
    success: bool
    data: Any = None
    error_message: str = ""
    items_collected: int = 0
    items: List[Dict] = field(default_factory=list)
    execution_time_ms: int = 0

    @classmethod
    def success_result(cls, items, metadata=None) -> "TaskResult":
        pass

    @classmethod
    def error_result(cls, error_message: str) -> "TaskResult":
        pass
```

### 16.5 使用示例

```python
from crawler_sdk import CrawlerSDK, BaseCrawler, Task, TaskResult

class WeiboCrawler(BaseCrawler):
    platform = "weibo"
    monitor_type = "hotsearch"

    def execute(self, task: Task) -> TaskResult:
        items = [{"rank": 1, "word": "热搜1"}]
        return TaskResult.success_result(items=items)

sdk = CrawlerSDK(
    endpoint="http://crawler-platform:8081",
    api_key="your-api-key",
    crawler_name="weibo-crawler",
    version="1.0.0",
)
sdk.register_crawler(WeiboCrawler())
sdk.start()
```

---

## 十七、插件接口

### 17.1 QueuePlugin 接口

```go
type QueuePlugin interface {
    Enqueue(ctx context.Context, task *dto.QueueTask) error
    EnqueueMulti(ctx context.Context, tasks []*dto.QueueTask) error
    Dequeue(ctx context.Context, queues []string, opts *DequeueOptions) (*dto.QueueTask, error)
    Done(ctx context.Context, taskID string, result *TaskResult) error
    Retry(ctx context.Context, taskID string, delay time.Duration) error
    Fail(ctx context.Context, taskID string, err *TaskFailure) error
    Length(ctx context.Context, queue string) (int, error)
    Ping(ctx context.Context) error
    Close() error
}
```

### 17.2 NotifierPlugin 接口

```go
type NotifierPlugin interface {
    Send(ctx context.Context, msg *NotificationMessage) (string, error)
    SendDingTalk(ctx context.Context, msg *DingTalkMessage) error
    SendFeishu(ctx context.Context, msg *FeishuMessage) error
    SendEmail(ctx context.Context, msg *EmailMessage) error
    SendWebhook(ctx context.Context, msg *WebhookMessage) error
    Ping(ctx context.Context) error
    Close() error
}
```

### 17.3 消息类型

```go
type NotificationMessage struct {
    ID          string
    Channel     NotificationChannel  // dingtalk/feishu/email/webhook
    Type       NotificationType
    Title      string
    Content    string
    Recipients []string
}

type DingTalkMessage struct {
    MsgType   string  // text/link/markdown
    Text      string
    Markdown  string
    IsAtAll   bool
    AtMobiles []string
}
```

---

## 附录

### A. 术语表

| 术语 | 说明 |
|------|------|
| API Gateway | 外部服务，路由/限流/鉴权 |
| Auth Center | 外部服务，权限校验，爬虫中台按需调用 |
| L5-Gateway | 爬虫中台的 HTTP/GRPC Server |
| L3-Auth | 爬虫中台的 Auth Center 客户端 |
| L4-Service | 业务编排层 |
| L2-Domain | 领域实体层，零依赖 |
| L1-Storage | 存储层 |

### B. 参考文档

- [go-vibe-framework](https://github.com/go-vibe/framework)
- [Auth Center 需求](../tag-sense/docs/AUTH-CENTER-REQUIREMENTS.md)

### C. 版本历史

| 版本 | 日期 | 说明 |
|------|------|------|
| V1.0 | 2026-04-20 | 初稿 |
| V2.0 | 2026-04-20 | 引入 API Gateway 和 Auth Center |
| V3.0 | 2026-04-21 | 明确 Auth Center 和 Gateway 为外部服务，按需集成 |
