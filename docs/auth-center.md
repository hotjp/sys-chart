# Auth-center 迁移至 vibe-go 框架方案

## 背景

auth-center 是企业级统一鉴权中心，采用 Go + Gin + GORM + MySQL 技术栈开发，满足等保三级安全标准。

vibe-go 是新一代 Go 生产框架，采用 **5层核心 + N插件** 架构，使用 Connect-go、ent、PostgreSQL 等现代化技术栈。

本迁移旨在将 auth-center 的核心功能迁移至 vibe-go 框架，同时将 Gateway 拆分为独立服务，享受架构升级带来的可维护性、可测试性和可观测性提升。

**架构变更**: 原单体架构 → **双服务架构** (Gateway + Auth Service)

---

## 技术栈对比

| 维度 | auth-center | vibe-go |
|------|-------------|---------|
| API 协议 | Gin + Swagger | Connect-go (gRPC + HTTP 双模) |
| Protobuf | - | buf + protoc-gen-go |
| ORM | GORM | ent |
| 数据库 | MySQL | PostgreSQL |
| ID 生成 | uint (自增) | ULID (全局唯一、时序) |
| 配置管理 | Viper | koanf |
| 日志 | rs/zerolog | log/slog (标准库) |
| API 文档 | Swagger | buf 生成 TS 客户端 |
| 链路追踪 | - | OpenTelemetry |
| 迁移工具 | 手工 SQL | ent/migrate |

---

## 架构设计：双服务分离

### 架构概览

```
                          ┌─────────────────────────────────────────┐
                          │              External Clients            │
                          │    (Web App, Mobile App, API Client)   │
                          └────────────────────┬──────────────────┘
                                               │ HTTPS / HTTP
                                               ▼
                          ┌─────────────────────────────────────────┐
                          │            Gateway Service (L5)           │
                          │  ┌─────────────────────────────────────┐│
                          │  │ TLS Termination                     ││
                          │  │ Protocol Adapter (HTTP/gRPC → gRPC) ││
                          │  │ Middleware (Recover/CORS/Logging)   ││
                          │  │ JWT Validation (只验证不解密业务)    ││
                          │  │ Rate Limiting                       ││
                          │  │ Metrics (Prometheus)                 ││
                          │  │ Tracing (OpenTelemetry)             ││
                          │  └─────────────────────────────────────┘│
                          └────────────────────┬──────────────────┘
                                               │ Internal gRPC
                          ┌────────────────────▼──────────────────┐
                          │           Auth Service (L3-L4-L2-L1)   │
                          │  ┌─────────────────────────────────────┐│
                          │  │ L3-Authz: 权限校验、RBAC            ││
                          │  │ L4-Service: 业务编排、输入校验       ││
                          │  │ L2-Domain: 领域实体、状态机、事件   ││
                          │  │ L1-Storage: ent + PostgreSQL + Redis││
                          │  └─────────────────────────────────────┘│
                          └─────────────────────────────────────────┘
```

### 项目结构

```
vibe-auth/                           # Monorepo
├── gateway/                         # API Gateway Service
│   ├── cmd/gateway/                 # 入口
│   │   └── main.go
│   ├── internal/
│   │   ├── gateway/                 # L5: Connect Handler, Middleware
│   │   │   ├── handler.go
│   │   │   ├── router.go
│   │   │   └── middleware/
│   │   │       ├── recover.go
│   │   │       ├── cors.go
│   │   │       ├── logging.go
│   │   │       └── metrics.go
│   │   └── authz/                  # L3: JWT验证、RBAC (部分下放到gateway)
│   │       ├── jwt.go
│   │       └── ratelimit.go
│   ├── api/                        # Protobuf 定义 (Gateway 对外 API)
│   │   └── gateway/v1/
│   │       └── gateway.proto
│   ├── configs/
│   │   └── gateway.yaml
│   └── go.mod
│
├── auth-center/                     # Core Auth Service
│   ├── cmd/auth-center/             # 入口
│   │   └── main.go
│   ├── internal/
│   │   ├── authz/                  # L3: 业务权限校验 (RPC拦截器)
│   │   ├── service/                # L4: 业务服务
│   │   │   ├── auth/
│   │   │   ├── user/
│   │   │   ├── role/
│   │   │   └── permission/
│   │   ├── domain/                 # L2: 领域模型
│   │   │   ├── user/
│   │   │   ├── role/
│   │   │   └── session/
│   │   └── storage/                # L1: ent + Repository
│   │       ├── ent/
│   │       ├── postgres/
│   │       └── redis/
│   ├── api/                        # Protobuf 定义 (内部 gRPC)
│   │   └── auth/v1/
│   │       └── auth.proto
│   ├── configs/
│   │   └── auth-center.yaml
│   └── go.mod
│
├── Makefile                         # 统一构建命令
└── docs/
    └── migration_plan.md
```

### 服务职责划分

| 层级 | Gateway | Auth Service |
|------|---------|--------------|
| L5-Gateway | ✅ TLS、协议适配、中间件 | ❌ |
| L3-Authz | ✅ JWT 验证、限流 | ✅ 业务权限校验 |
| L4-Service | ❌ | ✅ 全部业务逻辑 |
| L2-Domain | ❌ | ✅ 全部领域模型 |
| L1-Storage | ❌ | ✅ 数据库 + Redis |

### 通信方式

- **Gateway → Auth Service**: 内部 gRPC (明文，假设内网)
- **Auth Service 内部**: L3→L4→L2→L1 依赖注入
- **事件发布**: Outbox → Redis Stream (异步)

---

## 迁移范围

### 核心模块

| 模块 | 功能 | 优先级 |
|------|------|--------|
| User | 用户管理 | P0 |
| Role | 角色管理 | P0 |
| Permission | 权限管理 | P0 |
| Tenant | 租户管理 | P0 |
| Session | 会话管理 + JWT Token | P0 |
| AuditLog | 审计日志 | P1 |
| Auth | 登录/登出/改密 | P0 |

### 安全模块

| 模块 | 功能 | 优先级 |
|------|------|--------|
| MFA | TOTP 多因素认证 | P2 |
| PasswordPolicy | 密码策略 | P1 |
| BruteForceProtection | 暴力破解防护 | P1 |
| OAuth2 | OAuth 应用管理 | P2 |

---

## 分阶段实施计划

### Phase 1: 项目结构 + Gateway (预计 5-7 天)

**目标**: 搭建双服务项目结构，先实现 Gateway

#### 1.1 Monorepo 初始化
```
vibe-auth/
├── gateway/          # 新建
├── auth-center/      # 迁移现有 skeleton
├── Makefile
└── go.work           # Go workspace
```

#### 1.2 Gateway 服务实现
```
gateway/
├── cmd/gateway/main.go
├── internal/
│   ├── gateway/
│   │   ├── handler.go       # Connect RPC Handler
│   │   ├── router.go        # 路由配置
│   │   └── middleware/      # 中间件
│   │       ├── recover.go
│   │       ├── cors.go
│   │       ├── logging.go
│   │       └── metrics.go
│   └── authz/               # L3: JWT 验证下放到 Gateway
│       ├── jwt.go
│       └── ratelimit.go
├── api/gateway/v1/
│   ├── gateway.proto        # Gateway 对外 API
│   └── buf.yaml
└── configs/
    └── gateway.yaml
```

**Gateway 功能**:
- TLS 终止
- Connect RPC Handler (HTTP + gRPC 双模)
- JWT 验证 (不解密业务数据，只验证签名和有效期)
- Rate Limiting (基于 IP/User)
- Prometheus Metrics
- OpenTelemetry Tracing
- Health Endpoints (/healthz, /readyz)
- 内部 gRPC 调用转发到 Auth Service

#### 1.3 Protobuf 定义 (Gateway 对外 API)
```protobuf
// api/gateway/v1/gateway.proto
service GatewayService {
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Logout(LogoutRequest) returns (LogoutResponse);
  rpc Refresh(RefreshRequest) returns (RefreshResponse);
  rpc Validate(ValidateRequest) returns (ValidateResponse);
  rpc GetUser(GetUserRequest) returns (GetUserResponse);
  rpc ListUsers(ListUsersRequest) returns (ListUsersResponse);
  // ... 更多 API
}
```

---

### Phase 2: Auth Service 基础设施 (预计 3-5 天)

**目标**: Auth Service 的数据库、配置、依赖

#### 2.1 配置系统
- [ ] auth-center/internal/config/config.go - koanf 配置
- [ ] auth-center/configs/auth-center.yaml

#### 2.2 数据库层
- [ ] storage/postgres/client.go - pgx 连接池
- [x] storage/postgres/migrate.go - ent/migrate (已完成)
- [ ] migrations/000001_init_schema.up.sql (users, roles, permissions, tenants)

#### 2.3 Redis 层
- [ ] storage/redis/client.go
- [ ] storage/redis/token_blacklist.go

#### 2.4 Protobuf 定义 (Auth Service 内部 API)
```protobuf
// api/auth/v1/auth.proto
service AuthService {
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Logout(LogoutRequest) returns (LogoutResponse);
  rpc Refresh(RefreshRequest) returns (RefreshResponse);
  rpc Validate(ValidateRequest) returns (ValidateResponse);
}

service UserService {
  rpc CreateUser(CreateUserRequest) returns (CreateUserResponse);
  rpc GetUser(GetUserRequest) returns (GetUserResponse);
  rpc ListUsers(ListUsersRequest) returns (ListUsersResponse);
  rpc UpdateUser(UpdateUserRequest) returns (UpdateUserResponse);
  rpc DeleteUser(DeleteUserRequest) returns (DeleteUserResponse);
}
```

---

### Phase 3: 核心 Domain (预计 3-5 天)

**目标**: 定义所有领域实体和业务规则 (L2 层零外部依赖)

#### 3.1 User Aggregate
```
auth-center/internal/domain/user/
├── user.go        # User 实体
├── states.go      # 用户状态机 (active/suspended/locked)
└── events.go     # UserCreated, PasswordChanged...
```

#### 3.2 Role Aggregate
```
auth-center/internal/domain/role/
├── role.go        # Role 实体
└── events.go
```

#### 3.3 Permission Aggregate
```
auth-center/internal/domain/permission/
├── permission.go  # Permission 实体
└── events.go
```

#### 3.4 Tenant Aggregate
```
auth-center/internal/domain/tenant/
├── tenant.go      # Tenant 实体
└── events.go
```

#### 3.5 Session Aggregate
```
auth-center/internal/domain/session/
├── session.go     # Session 实体 (对应 JWT Claims)
├── states.go      # active/expired/revoked
└── events.go     # SessionCreated, SessionRevoked...
```

#### 3.6 AuditLog Aggregate
```
auth-center/internal/domain/audit/
├── audit_log.go
└── events.go
```

#### 3.7 共享内核
```
auth-center/internal/domain/
├── types.go       # ULID、Time 等通用类型
├── errors.go      # 错误码定义 (L2xxx)
└── events.go      # 事件协议、状态机框架
```

---

### Phase 4: Storage 层 (预计 3-5 天)

**目标**: ent Schema + Repository 实现 (L1 层)

#### 4.1 Ent Schema
```
auth-center/internal/storage/ent/schema/
├── user.go        # users 表
├── role.go        # roles 表
├── permission.go  # permissions 表
├── tenant.go      # tenants 表
├── session.go     # sessions 表 (用于 Refresh Token 存储)
└── audit_log.go   # audit_logs 表
```

#### 4.2 Repository 实现
```
auth-center/internal/storage/postgres/
├── user_repo.go
├── role_repo.go
├── permission_repo.go
├── tenant_repo.go
├── session_repo.go
└── audit_repo.go

auth-center/internal/storage/redis/
├── cache_repo.go  # 权限缓存、会话缓存
└── token_blacklist.go
```

#### 4.3 Outbox 模式
- [ ] auth-center/internal/storage/postgres/outbox.go - 事件发往 Redis Stream

---

### Phase 5: Service 层 (预计 5-7 天)

**目标**: 业务编排和领域协调 (L4 层)

#### 5.1 AuthService
```go
auth-center/internal/service/auth/
├── login.go       # 登录流程
├── logout.go      # 登出 (Token 黑名单)
├── refresh.go    # Refresh Token 换发
├── change_password.go
└── validate.go   # Token 验证
```

#### 5.2 UserService
```go
auth-center/internal/service/user/
├── create.go     # 创建用户
├── update.go     # 更新用户
├── delete.go     # 删除用户
├── list.go       # 查询用户
└── admin.go     # 管理员操作
```

#### 5.3 RoleService
```go
auth-center/internal/service/role/
├── create.go
├── assign.go     # 分配角色给用户
├── add_permissions.go
└── list.go
```

#### 5.4 PermissionService
```go
auth-center/internal/service/permission/
├── create.go
├── tree.go       # 权限树
└── check.go     # 权限检查
```

#### 5.5 SessionService
```go
auth-center/internal/service/session/
├── create.go     # 创建会话
├── revoke.go     # 撤销会话
├── list.go       # 用户会话列表
└── cleanup.go   # 清理过期会话
```

#### 5.6 AuditService
```go
auth-center/internal/service/audit/
├── log.go        # 记录审计日志
├── query.go      # 查询审计日志
└── export.go    # 导出审计日志
```

---

### Phase 6: Gateway 与 Auth Service 集成 (预计 3-5 天)

**目标**: Gateway 转发请求到 Auth Service

#### 6.1 gRPC 客户端
```go
gateway/internal/
└── grpc/
    ├── auth_client.go   # AuthService gRPC 客户端
    └── user_client.go   # UserService gRPC 客户端
```

#### 6.2 请求转发
- Login → Gateway → AuthService.Login
- GetUser → Gateway (JWT验证) → AuthService.GetUser
- ListUsers → Gateway (JWT验证) → AuthService.ListUsers

#### 6.3 Auth Service L3 Authz 拦截器
```go
auth-center/internal/authz/
├── rbac.go       # RBAC 权限检查 (业务层)
└── tenant.go     # 租户隔离检查
```

---

### Phase 7: 安全增强 (预计 5-7 天)

#### 7.1 MFA (TOTP)
```go
auth-center/internal/service/mfa/
├── enable.go      # 启用 MFA
├── verify.go      # 验证 TOTP
└── backup_codes.go # 备用码
```

#### 7.2 Password Policy
```go
auth-center/internal/service/password/
├── check.go       # 复杂度检查
├── history.go     # 历史密码检查
└── expire.go      # 密码过期检查
```

#### 7.3 Brute Force Protection
```go
auth-center/internal/service/security/
├── lockout.go     # 账户锁定
├── detection.go   # 暴力破解检测
└── notification.go # 登录通知
```

---

## 数据库迁移 SQL 对照

### auth-center 原有表 → vibe-go 目标表

| auth-center (MySQL) | vibe-go (PostgreSQL) | 变化 |
|---------------------|---------------------|------|
| users | users | id: uint → ULID, 添加 version |
| roles | roles | id: uint → ULID |
| permissions | permissions | id: uint → ULID |
| tenants | tenants | id: uint → ULID |
| sessions | sessions | id: uint → ULID, 添加 version |
| audit_logs | audit_logs | id: uint → ULID |
| role_permissions | role_permissions | 联合主键改为外键 |
| oauth_applications | oauth_applications | id: uint → ULID |
| login_lockouts | login_lockouts | 新增 |

---

## API 映射

### Connect RPC vs Gin HTTP

| auth-center HTTP | vibe-go RPC | 说明 |
|-----------------|-------------|------|
| POST /api/auth/login | AuthService.Login | |
| POST /api/auth/logout | AuthService.Logout | |
| POST /api/auth/refresh | AuthService.Refresh | |
| POST /api/auth/validate | AuthService.Validate | |
| GET /api/admin/users | UserService.ListUsers | |
| POST /api/admin/users | UserService.CreateUser | |
| PUT /api/admin/users/:id | UserService.UpdateUser | |
| DELETE /api/admin/users/:id | UserService.DeleteUser | |
| GET /api/admin/roles | RoleService.ListRoles | |
| POST /api/admin/roles | RoleService.CreateRole | |
| GET /api/admin/permissions | PermissionService.ListPermissions | |

---

## 错误码对照

| 范围 | 含义 | 示例 |
|------|------|------|
| L2001xx | Domain 层错误 | L200101: 用户不存在 |
| L3001xx | Storage 层错误 | L300101: 数据库连接失败 |
| L4001xx | Authz 层错误 | L400101: Token 无效 |
| L5001xx | Gateway 层错误 | L500101: 请求超时 |

---

## 测试策略

### 单元测试
- Domain 层: 状态机、业务不变量
- Service 层: 使用 mock Repository
- 使用: testify + gomock + miniredis

### 集成测试
- 使用 testcontainers 启动独立 PostgreSQL + Redis
- 每测试独立 schema
- 覆盖: AuthService, UserService 等核心流程

---

## 部署要点

### 双服务部署架构

```
                    ┌─────────────────────────────────────────────────────┐
                    │                   Kubernetes / Docker Compose         │
                    │                                                      │
                    │   ┌──────────────────────────────────────────────┐  │
                    │   │            Gateway Service                    │  │
                    │   │  Port: 28000 (HTTP/gRPC)                     │  │
                    │   │  Port: 29000 (Metrics)                       │  │
                    │   └─────────────────────┬────────────────────────┘  │
                    │                         │ gRPC (内网)                │
                    │   ┌─────────────────────▼────────────────────────┐  │
                    │   │          Auth Service                         │  │
                    │   │  Port: 28010 (gRPC only, 不对外暴露)         │  │
                    │   │  Port: 29010 (Metrics)                       │  │
                    │   │  Port: 26010 (Pprof)                        │  │
                    │   └─────────────────────┬────────────────────────┘  │
                    │                         │                          │
                    │   ┌─────────────────────▼────────────────────────┐  │
                    │   │              PostgreSQL + Redis               │  │
                    │   └──────────────────────────────────────────────┘  │
                    └─────────────────────────────────────────────────────┘
```

### 环境变量

**Gateway**:
```bash
# 监听地址
GATEWAY_ADDR=:28000
GATEWAY_METRICS=:29000

# Auth Service gRPC 地址
AUTH_SERVICE_ADDR=localhost:28010

# JWT (与 Auth Service 共享)
JWT_SECRET=xxx

# Rate Limit
RATE_LIMIT_QPS=100
```

**Auth Service**:
```bash
# gRPC 监听地址
AUTH_ADDR=:28010
AUTH_METRICS=:29010
AUTH_PPROF=:26010

# 数据库
DB_HOST=localhost
DB_PORT=5432
DB_NAME=auth_center
DB_USER=postgres
DB_PASSWORD=xxx

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=xxx

# JWT (与 Gateway 共享)
JWT_SECRET=xxx
```

### 端口分配

| 环境 | Gateway | Auth Service | Gateway Metrics | Auth Metrics |
|------|---------|-------------|-----------------|--------------|
| dev | 28000 | 28010 | 29000 | 29010 |
| test | 28001 | 28011 | 29001 | 29011 |
| pre | 28002 | 28012 | 29002 | 29012 |
| prod | 28003 | 28013 | 29003 | 29013 |

---

## 风险与注意事项

1. **数据迁移**: MySQL → PostgreSQL 需要数据迁移脚本，ULID 与 uint 不兼容
2. **API 兼容性**: Connect RPC 与原有 HTTP API 不兼容，前端需要适配
3. **SM2 支持**: 如需保留 SM2 签名，需要移植 gmsm 库
4. **Refresh Token**: 原有 MySQL 存储 Session，迁移后继续使用 Redis 存储
5. **双服务复杂度**: Gateway 和 Auth Service 需要分开部署、监控，增加了运维复杂度
6. **内网通信**: Gateway → Auth Service 的 gRPC 通信需要确保内网安全性

---

## 附录

- 原项目文档: `/Users/king/Documents/KingCode/auth-center/README.md`
- 原数据库迁移: `/Users/king/Documents/KingCode/auth-center/db/migrations/`
- 原 Model 定义: `/Users/king/Documents/KingCode/auth-center/internal/model/`
- 原 Service 实现: `/Users/king/Documents/KingCode/auth-center/internal/service/`
