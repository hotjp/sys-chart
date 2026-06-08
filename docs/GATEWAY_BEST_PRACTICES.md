# API Gateway 最佳实践与规范

> Gateway 是整个系统的**统一安全边界**和**流量入口**。
>
> 后端服务不重复实现 Auth / XSS / RateLimit / CORS / Audit。所有流量必须先经过 Gateway。

---

## 一、Gateway 的核心定位

### 1.1 唯一安全层原则

```
前端 / 移动端 / 第三方 ──→ Gateway ──→ 后端服务
                              ↑
                    [唯一的安全执行者]
```

Gateway 是系统**唯一的**以下能力的执行者：

| 能力 | Gateway 负责 | 后端禁止重复实现 |
|------|-------------|-----------------|
| CORS | ✅ 统一配置 | ❌ 后端不处理 |
| XSS 防护头（CSP 等） | ✅ 统一注入 | ❌ 后端不设置 |
| RateLimit | ✅ 基于 ClientIP 限速 | ❌ 后端不限速 |
| API Key 认证 | ✅ 校验 `X-API-Key` | ❌ 后端不校验 |
| JWT 认证 | ✅ 校验 `Authorization` | ❌ 后端不解析 JWT |
| RBAC 鉴权 | ✅ 基于角色/权限判断 | ❌ 后端不做权限判断 |
| Audit 审计日志 | ✅ 记录请求全链路 | ❌ 后端不记审计 |
| Circuit Breaker | ✅ 服务熔断 | ❌ 后端不处理 |
| TraceID 传播 | ✅ 注入 `X-Trace-ID` | ❌ 后端不生成 |

### 1.2 信任边界

Gateway 与后端服务之间是**信任边界**：

- **外网 → Gateway**：不可信，必须完整校验
- **Gateway → 后端**：内网可信，后端直接信任 Gateway 注入的 header

后端 connect handler **不**验证 JWT、**不**做 RBAC、**不**检查 RateLimit。

---

## 二、路由设计规范

### 2.1 统一路径前缀

所有对外暴露的 API 统一走 `/api/v1/{service}/` 前缀：

```
/api/v1/auth/*      → auth-center:8080
/api/v1/tagsense/*  → tag-sense:8081
/api/v1/order/*     → order-svc:8083
```

### 2.2 路由优先级（registerRoutes 顺序）

```go
func (g *Gateway) registerRoutes(mux *http.ServeMux) {
    // 1. 健康检查（免认证）
    mux.HandleFunc("/live", g.handleLive)
    mux.HandleFunc("/ready", g.handleReady)
    mux.HandleFunc("/health", g.handleHealth)
    
    // 2. WebSocket（单独处理）
    mux.HandleFunc("/ws/", g.handleWebSocket())
    
    // 3. 统一 API 入口（所有服务走 connect proxy + auth chain）
    // /api/v1/auth/*     → auth proxy → auth-center
    // /api/v1/tagsense/* → tag proxy  → tag-sense
    mux.Handle("/api/v1/", g.authChain(g.connectProxy()))
}
```

**禁止**在 gateway 本地运行 connect handler：

```go
// ❌ 错误：在 gateway 本地创建 auth handler
authServer := authv1connect.NewAuthServiceServer(authzLayer)
mux.Handle("/api/v1/auth/", authHandler)

// ✅ 正确：gateway 只做 proxy，auth handler 在 auth-center 里运行
authProxy := NewConnectProxy("http://auth-center:8080")
mux.Handle("/api/v1/auth/", g.authChain(authProxy))
```

### 2.3 白名单路径

以下路径**跳过** auth chain（仅用于公开接口）：

```go
whitelist := []string{
    "/api/v1/auth/login",
    "/api/v1/auth/refresh",
    "/api/v1/auth/validate",
    "/api/v1/auth/register",
    "/api/v1/auth/captcha/generate",
    "/api/v1/auth/captcha/verify",
    "/live",
    "/ready",
    "/health",
}
```

**新增白名单路径需经过安全评审**。

---

## 三、Auth Interceptor Chain 规范

### 3.1 完整链路（必须按顺序）

```
请求到达 Gateway
    ↓
[1] CORS + XSS 安全头注入
    ↓
[2] 白名单检查（命中则直接 proxy）
    ↓
[3] RateLimit（基于 ClientIP + path）
    ↓
[4] 认证（二选一）
    ├─ X-API-Key → API Key 认证
    └─ Authorization: Bearer → JWT 认证
    ↓
[5] RBAC 鉴权（HTTP Method → Action 映射）
    ↓
[6] 请求变换（Transform Rules）
    ↓
[7] Audit 日志记录（请求前）
    ↓
[8] 向后端注入用户上下文 header
    ↓
[9] Circuit Breaker 检查
    ↓
[10] Connect Proxy 转发到后端
    ↓
[11] Audit 日志记录（响应后，含 latency、status）
```

### 3.2 HTTP Method → RBAC Action 映射

```go
func mapHTTPMethodToAction(method string) string {
    switch method {
    case "GET", "HEAD", "OPTIONS":
        return "read"
    case "POST":
        return "write"
    case "PUT", "PATCH":
        return "update"
    case "DELETE":
        return "delete"
    default:
        return "execute"
    }
}
```

### 3.3 认证失败响应规范

| 场景 | HTTP Status | 响应体 | 日志级别 |
|------|-------------|--------|----------|
| 缺少 Token | 401 | `{"error":"Authorization required"}` | Debug |
| Token 过期 | 401 | `{"error":"Invalid or expired token"}` | Debug |
| API Key 无效 | 401 | `{"error":"Invalid API key"}` | Debug |
| RBAC 拒绝 | 403 | `{"error":"Permission denied"}` | Warn |
| RateLimit 超限 | 429 | `{"error":"Rate limit exceeded"}` + `Retry-After` | Warn |

---

## 四、向后端注入的 Header

Gateway 通过**必须**向后端注入以下 header，后端直接信任：

| Header | 类型 | 示例 | 说明 |
|--------|------|------|------|
| `X-User-ID` | string | `123` | 用户 ID |
| `X-Username` | string | `admin` | 用户名 |
| `X-Role` | string | `super_admin` | 角色 |
| `X-Tenant-ID` | string | `1` | 租户 ID |
| `X-Session-ID` | string | `sess_abc...` | 会话 ID（JWT 场景） |
| `X-API-Key-ID` | string | `key_xxx` | API Key ID（API Key 场景） |
| `X-Trace-ID` | string | `uuid` | 链路追踪 ID |

### 注入时机

```go
// 认证通过后，proxy 转发前
r.Header.Set("X-User-ID", fmt.Sprintf("%d", claims.UserID))
r.Header.Set("X-Username", claims.Username)
r.Header.Set("X-Role", claims.Role)
r.Header.Set("X-Tenant-ID", fmt.Sprintf("%d", claims.TenantID))
r.Header.Set("X-Session-ID", claims.SessionID)
r.Header.Set("X-Trace-ID", traceID)
```

### 后端使用方式

```go
// 后端 connect handler（不解析 JWT，直接读 header）
func (s *server) ListUsers(ctx context.Context, req *connect.Request[pb.ListUsersRequest]) (*connect.Response[pb.ListUsersResponse], error) {
    userID := req.Header().Get("X-User-ID")
    role := req.Header().Get("X-Role")
    tenantID := req.Header().Get("X-Tenant-ID")
    
    // 生产环境：必须校验 header 存在
    if os.Getenv("APP_ENV") == "production" && userID == "" {
        return nil, connect.NewError(connect.CodeUnauthenticated, errors.New("missing gateway header"))
    }
    
    // 开发环境：允许直连，给 mock user
    if userID == "" {
        userID = "dev-user"
        role = "super_admin"
    }
    
    return s.usecase.ListUsers(ctx, userID, role, tenantID, req.Msg)
}
```

---

## 五、XSS / 安全头统一注入

Gateway **必须**在响应中注入以下安全头，后端**禁止**重复设置：

```go
func (g *Gateway) securityHeaders(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        w.Header().Set("Content-Security-Policy", "default-src 'self'")
        w.Header().Set("X-Frame-Options", "DENY")
        w.Header().Set("X-Content-Type-Options", "nosniff")
        w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
        w.Header().Set("X-XSS-Protection", "0") // 现代浏览器用 CSP 替代
        w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        
        next.ServeHTTP(w, r)
    })
}
```

---

## 六、Connect Proxy 实现规范

### 6.1 统一 Proxy 结构

所有后端服务使用统一的 Connect Proxy：

```go
package gateway

import (
    "net/http"
    "net/http/httputil"
    "net/url"
)

type ConnectProxy struct {
    serviceName string
    proxy       *httputil.ReverseProxy
}

func NewConnectProxy(serviceName, targetURL string) (*ConnectProxy, error) {
    target, err := url.Parse(targetURL)
    if err != nil {
        return nil, err
    }
    
    return &ConnectProxy{
        serviceName: serviceName,
        proxy:       httputil.NewSingleHostReverseProxy(target),
    }, nil
}

func (p *ConnectProxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    // 此时 r 已经被 auth chain 注入了 X-User-ID 等 header
    p.proxy.ServeHTTP(w, r)
}
```

### 6.2 协议兼容性

Connect Proxy 是**协议透明**的：

| 前端 Content-Type | Gateway 转发 Content-Type | 后端收到的格式 |
|-------------------|---------------------------|---------------|
| `application/json` | 原样转发 | JSON |
| `application/proto` | 原样转发 | Binary Protobuf |
| `application/grpc-web+json` | 原样转发 | gRPC-Web JSON |
| `application/grpc-web+proto` | 原样转发 | gRPC-Web Binary |

Gateway **不解析、不转换** body，只做透明代理 + auth。

### 6.3 超时配置

```go
timeout := 30 * time.Second
ctx, cancel := context.WithTimeout(r.Context(), timeout)
defer cancel()

proxy.ServeHTTP(w, r.WithContext(ctx))
```

---

## 七、服务注册规范

### 7.1 硬编码注册（当前方式）

```go
// cmd/server/main.go
registry := domain.NewServiceRegistry()
registry.AddService("auth",     cfg.Authz.AuthCenterURL)   // http://auth-center:8080
registry.AddService("tagsense", cfg.Services.TagsenseURL)  // http://tag-sense:8081
// registry.AddService("order",  cfg.Services.OrderURL)     // http://order-svc:8083
```

### 7.2 新增服务的 checklist

接入新后端服务时，按以下步骤操作：

- [ ] 在 `cmd/server/main.go` 中 `registry.AddService("{service}", url)`
- [ ] 在 `config.yaml` 和 `config.go` 中增加对应配置项
- [ ] 在 `docker-compose.dev.yml` 中增加服务定义
- [ ] 确认后端服务已生成 connect-go server handler
- [ ] 前端安装对应 SDK（`@auth/admin-sdk`、`@tag-sense/sdk` 等）
- [ ] 前端 `main.tsx` 中 `init{Service}Client({ baseUrl: import.meta.env.VITE_API_BASE_URL })`

### 7.3 健康检查

Gateway 的 `/ready` 端点必须检查所有已注册后端服务的健康状态：

```go
func (g *Gateway) handleReady(w http.ResponseWriter, r *http.Request) {
    // 检查所有已注册服务
    for name, endpoint := range g.registry.services {
        if err := g.svc.HealthCheckService(ctx, name, endpoint.URL); err != nil {
            http.Error(w, fmt.Sprintf("%s not ready", name), http.StatusServiceUnavailable)
            return
        }
    }
    w.Write([]byte(`{"status":"ready"}`))
}
```

---

## 八、环境配置约定

### 8.1 docker-compose.dev.yml

```yaml
api-gateway:
  build:
    context: .
    dockerfile: Dockerfile.dev
  container_name: dev-api-gateway
  ports:
    - "8082:8080"   # 前端唯一入口
    - "9092:9092"   # metrics / health
  environment:
    APP_SERVER_PORT: 8080
    APP_SERVER_METRICS_PORT: 9092
    APP_DATABASE_DSN: "postgres://devuser:devpass@postgres:5432/apigateway?sslmode=disable"
    APP_REDIS_ADDR: "redis:6379"
    APP_AUTHZ_AUTH_CENTER_URL: "http://auth-center:8080"
    APP_SERVICES_TAGSENSE_URL: "http://tag-sense:8081"
    # APP_SERVICES_ORDER_URL: "http://order-svc:8083"
```

### 8.2 本地开发时前端连接

```bash
# 前端 .env.development
VITE_API_BASE_URL=http://localhost:8082
```

### 8.3 后端直连调试（仅后端开发）

```bash
# 前端临时直连后端（绕过 Gateway，仅本地调试）
VITE_API_BASE_URL=http://localhost:8080
```

**注意**：直连时后端享受不到 Gateway 的 auth、rate limit、audit，**禁止**在生产或测试环境使用。

---

## 九、监控与可观测性

### 9.1 必须暴露的指标

| 指标 | 类型 | 说明 |
|------|------|------|
| `gateway_requests_total` | Counter | 总请求数（按 service, method, status） |
| `gateway_request_duration_ms` | Histogram | 请求耗时 |
| `gateway_rate_limit_hits` | Counter | 限流命中次数 |
| `gateway_auth_failures` | Counter | 认证失败次数（按 reason） |
| `gateway_rbac_denials` | Counter | RBAC 拒绝次数 |
| `gateway_circuit_breaker_state` | Gauge | 熔断器状态（0=closed, 1=open, 2=half-open） |
| `gateway_active_connections` | Gauge | 当前活跃连接数 |

### 9.2 日志规范

每条请求日志必须包含：

```json
{
  "time": "2026-01-01T00:00:00Z",
  "level": "INFO",
  "trace_id": "uuid",
  "user_id": "123",
  "username": "admin",
  "role": "super_admin",
  "tenant_id": "1",
  "service": "auth",
  "method": "POST",
  "path": "/api/v1/auth/ListUsers",
  "status_code": 200,
  "latency_ms": 15,
  "client_ip": "192.168.1.1",
  "user_agent": "Mozilla/5.0...",
  "layer": "L5"
}
```

---

## 十、禁止事项（红线）

| ❌ 禁止行为 | 原因 |
|-----------|------|
| 在 Gateway 本地运行 connect handler | auth 逻辑分散，路径冲突 |
| 后端自己解析 JWT | 安全边界混乱，Gateway 是唯一校验方 |
| 后端自己做 RBAC 鉴权 | 重复造轮子，策略不一致 |
| 后端自己设置 CORS / XSS 头 | Gateway 已统一处理 |
| 后端自己限速 | Gateway 已统一限速 |
| 前端直连后端服务 | 绕过 Gateway 安全层 |
| Connect 路径跳过 auth chain | 严重安全漏洞 |
| 向后端暴露原始 JWT token | 后端不需要知道 token，只需 `X-User-ID` |

---

## 十一、Gateway 内部调用 Auth-Center 校验权限

> ⚠️ **现状说明**：当前 Gateway 的 JWT 校验和 RBAC 鉴权均在**本地内存**中完成，**尚未通过 RPC 调用 auth-center**。以下章节先描述当前实现，再给出向 auth-center 迁移的建议路径。

### 11.1 调用链路

当前 Gateway 的认证鉴权链路如下：

```
请求到达 Gateway
    ↓
[1] 白名单检查（命中则跳过）
    ↓
[2] RateLimit（基于 ClientIP + path）
    ↓
[3] 认证（二选一）
    ├─ X-API-Key → API Key 本地校验
    └─ Authorization: Bearer → JWT 本地解析（验签、过期）
    ↓
[4] RBAC 鉴权 → 本地内置角色 / JWT claims 中的 Permissions
    ↓
[5] 向后端注入 X-User-ID 等 header
    ↓
[6] Connect Proxy 转发到后端
```

**当前实现要点**：
- **JWT 校验**：`internal/authz/authz.go` 的 `ValidateToken()` 使用 `jwt.ParseWithClaims` 本地验签和检查过期时间，不调用 auth-center。
- **RBAC 鉴权**：`internal/service/rbac.go` 的 `RBACAuthorizer.Authorize()` 在本地完成权限判断，不调用 auth-center 的 `CheckPermission` RPC。
- **auth 路由**：`/api/v1/auth/*` 在 Gateway 本地通过 `authv1connect.NewAuthServiceServer(authzLayer)` 运行 connect handler，**并未代理到 auth-center**。

**目标链路（推荐改进）**：

```
请求到达 Gateway
    ↓
JWT 本地解析（验签、过期）
    ↓
RBAC 查询 → 优先查 Redis 缓存 → miss 则调用 auth-center PermissionService/CheckPermission
    ↓
向后端注入 header → Proxy 转发
```

auth-center 提供的 Connect/gRPC 接口（`auth-center2/api/auth/v1/`）：

| 服务 | RPC 方法 | 用途 |
|------|----------|------|
| `AuthService` | `Validate` | 校验 access_token 有效性 |
| `PermissionService` | `CheckPermission` | 校验用户是否拥有某资源/操作的权限 |
| `PermissionService` | `GetPermissionTree` | 获取权限树 |

### 11.2 校验时机

**当前**：每个需要鉴权的请求都会触发一次本地 JWT 解析和 RBAC 判断，无外部 RPC 开销，但权限数据可能滞后。

**建议策略**：

1. **JWT 校验**：每次请求都进行本地解析（快速，无需 RPC），因为 JWT 自包含签名和过期信息。
2. **RBAC 查询**：
   - 优先查 Gateway 本地 **Redis 缓存**（`auth:perm:{user_id}:{resource}:{action}`）。
   - 缓存 miss 时，调用 auth-center `PermissionService.CheckPermission`。
   - 缓存命中时直接返回结果，减少对 auth-center 的调用压力。

### 11.3 JWT 校验

当前 Gateway 在 `internal/authz/authz.go` 中本地完成 JWT 全量校验：

```go
// 当前实现：本地验签 + 过期检查 + JTI 黑名单
token, err := jwt.ParseWithClaims(tokenString, claims, func(token *jwt.Token) (interface{}, error) {
    return a.jwtSecret, nil
})

// 检查 JTI 是否被撤销（Redis 黑名单）
if claims.ID != "" {
    jtiBlacklisted, err := a.redis.IsJTIBlacklisted(ctx, claims.ID)
    if jtiBlacklisted {
        return nil, errors.New("token is revoked")
    }
}
```

**设计建议**：
- **继续本地解析 JWT**（Gateway 持有 `jwtSecret`），避免每次请求都 RPC 调用 auth-center，降低延迟。
- **黑名单同步**：Gateway 通过 Redis 共享 JTI 黑名单，auth-center 在登出/吊销 token 时写入黑名单，Gateway 读取即可。
- **可选增强**：在 token 即将过期时，Gateway 可异步调用 auth-center `AuthService.Validate` 进行刷新提示，但这属于体验优化，非必需。

### 11.4 权限缓存

当前 `internal/service/rbac.go` 中已预留 Redis 缓存接口，但 **尚未实现**：

```go
// internal/service/rbac.go

// RBACCache 接口定义
type RBACCache interface {
    GetRBAC(ctx context.Context, userID uint, role, resource, action string) (bool, bool)
    SetRBAC(ctx context.Context, userID uint, role, resource, action string, allowed bool)
}

// RedisRBACCache —— TODO 待实现
func (c *RedisRBACCache) GetRBAC(ctx context.Context, userID uint, role, resource, action string) (bool, bool) {
    // TODO: Implement with real Redis client
    return false, false
}

func (c *RedisRBACCache) SetRBAC(ctx context.Context, userID uint, role, resource, action string, allowed bool) {
    // TODO: Implement with real Redis client
}
```

**建议实现**：

```go
// 推荐的 Redis 缓存实现
func (c *RedisRBACCache) GetRBAC(ctx context.Context, userID uint, role, resource, action string) (bool, bool) {
    key := fmt.Sprintf("auth:perm:%d:%s:%s", userID, resource, action)
    val, err := c.redis.Get(ctx, key).Result()
    if err == redis.Nil {
        return false, false // 未命中
    }
    if err != nil {
        return false, false // 缓存错误，降级到 DB
    }
    return val == "1", true
}

func (c *RedisRBACCache) SetRBAC(ctx context.Context, userID uint, role, resource, action string, allowed bool) {
    key := fmt.Sprintf("auth:perm:%d:%s:%s", userID, resource, action)
    val := "0"
    if allowed {
        val = "1"
    }
    c.redis.Set(ctx, key, val, 5*time.Minute)
}
```

**缓存 TTL 建议**：
| 数据类型 | 缓存 Key | TTL | 说明 |
|----------|----------|-----|------|
| 权限决策 | `auth:perm:{user_id}:{resource}:{action}` | 5 min | 短 TTL，保证权限变更及时生效 |
| 用户角色 | `auth:roles:{user_id}` | 10 min | 角色列表缓存 |
| 角色权限 | `auth:role_perms:{role}` | 15 min | 角色-权限映射缓存 |
| JTI 黑名单 | `auth:blacklist:{jti}` | 与 token 过期时间一致 | 吊销 token |

### 11.5 降级策略

**当前现状**：由于 Gateway 的 RBAC 完全在本地完成（基于内置角色 + JWT claims），不存在 auth-center 不可用导致的鉴权失败问题。但这也带来一个缺陷：**权限变更后 Gateway 无法感知**（因为 JWT claims 是签发时的快照）。

**建议的降级策略（接入 auth-center CheckPermission 后）**：

```
auth-center CheckPermission 调用
    ↓
成功 → 缓存结果 → 返回
    ↓
超时 / 连接失败
    ↓
查本地 Redis 缓存
    ├─ 命中 → 返回缓存结果（允许或拒绝）
    └─ miss → Fail Closed（返回 503 Service Unavailable）
```

**Fail Closed vs Fail Open**：
- **生产环境必须 Fail Closed**（拒绝请求），防止 auth-center 宕机时绕过权限控制。
- 开发/测试环境可配置为 Fail Open，使用 JWT claims 中的权限兜底。

```go
// 建议的降级逻辑伪代码
func (a *RBACAuthorizer) AuthorizeWithFallback(ctx context.Context, rbacCtx *RBACContext, resource, action string) error {
    // 1. 尝试调用 auth-center
    allowed, err := a.callAuthCenter(ctx, rbacCtx.UserID, resource, action)
    if err == nil {
        a.cache.SetRBAC(ctx, rbacCtx.UserID, rbacCtx.Role, resource, action, allowed)
        if allowed {
            return nil
        }
        return domain.ErrPermissionDenied
    }

    // 2. auth-center 不可用，查缓存
    if cached, hit := a.cache.GetRBAC(ctx, rbacCtx.UserID, rbacCtx.Role, resource, action); hit {
        if cached {
            return nil
        }
        return domain.ErrPermissionDenied
    }

    // 3. 缓存 miss → Fail Closed
    return connect.NewError(connect.CodeUnavailable, errors.New("auth-center unavailable, permission check failed"))
}
```

### 11.6 性能优化

**当前缺失项**：

1. **批量校验**：当前每个请求只校验一个 `(resource, action)` 对。对于需要多权限校验的场景（如同时需要 `user:read` 和 `order:write`），应支持批量调用 `CheckPermission` 或缓存聚合结果。

2. **异步预热**：Gateway 启动时或定时任务中，异步调用 auth-center 获取热点用户的权限列表，预热 Redis 缓存。

3. **本地短路**：
   - `admin` 角色直接放行（当前已实现）。
   - 公共读接口（如 `/api/v1/tagsense/ListTags`）可在 Gateway 配置静态白名单，跳过 RBAC RPC。

4. **连接池复用**：使用 Connect-go client 时应复用 `http.Client`，避免每次请求新建连接：
   ```go
   httpClient := &http.Client{
       Timeout: 5 * time.Second,
       Transport: &http.Transport{
           MaxIdleConns:        100,
           MaxIdleConnsPerHost: 10,
           IdleConnTimeout:     90 * time.Second,
       },
   }
   authClient := authv1connect.NewAuthServiceClient(httpClient, authCenterURL)
   permClient := authv1connect.NewPermissionServiceClient(httpClient, authCenterURL)
   ```

### 11.7 代码示例

#### 11.7.1 创建 auth-center Connect Client

```go
package authz

import (
    "net/http"
    "time"

    "connectrpc.com/connect"
    authv1 "github.com/vibe-go/auth-center/gen/auth/v1"
    "github.com/vibe-go/auth-center/gen/auth/v1/authv1connect"
)

// AuthCenterClient wraps connect clients for auth-center.
type AuthCenterClient struct {
    authClient authv1connect.AuthServiceClient
    permClient authv1connect.PermissionServiceClient
}

// NewAuthCenterClient creates a new auth-center client.
func NewAuthCenterClient(baseURL string) *AuthCenterClient {
    httpClient := &http.Client{
        Timeout: 5 * time.Second,
        Transport: &http.Transport{
            MaxIdleConnsPerHost: 10,
        },
    }
    return &AuthCenterClient{
        authClient: authv1connect.NewAuthServiceClient(httpClient, baseURL),
        permClient: authv1connect.NewPermissionServiceClient(httpClient, baseURL),
    }
}

// CheckPermission calls auth-center PermissionService.CheckPermission.
func (c *AuthCenterClient) CheckPermission(ctx context.Context, userID, resource, action string) (bool, error) {
    req := connect.NewRequest(&authv1.CheckPermissionRequest{
        UserId:   userID,
        Resource: resource,
        Action:   action,
    })
    resp, err := c.permClient.CheckPermission(ctx, req)
    if err != nil {
        return false, err
    }
    return resp.Msg.Allowed, nil
}
```

#### 11.7.2 Gateway 中调用 CheckPermission 的标准写法

```go
// internal/service/rbac.go 改进版

func (a *RBACAuthorizer) Authorize(ctx context.Context, rbacCtx *domain.RBACContext, resource, action string) error {
    if rbacCtx == nil {
        return domain.NewRBACError(domain.RBACErrForbidden, "authorization context is nil")
    }

    // Admin 快速通道
    if rbacCtx.Role == "admin" {
        return nil
    }

    // 1. 查本地缓存
    if a.redis != nil {
        if allowed, hit := a.redis.GetRBAC(ctx, rbacCtx.UserID, rbacCtx.Role, resource, action); hit {
            if allowed {
                return nil
            }
            return domain.NewRBACError(domain.RBACErrPermissionDenied, "permission denied")
        }
    }

    // 2. 调用 auth-center CheckPermission（推荐接入）
    if a.authCenter != nil {
        userIDStr := fmt.Sprintf("%d", rbacCtx.UserID)
        allowed, err := a.authCenter.CheckPermission(ctx, userIDStr, resource, action)
        if err == nil {
            // 写入缓存
            if a.redis != nil {
                a.redis.SetRBAC(ctx, rbacCtx.UserID, rbacCtx.Role, resource, action, allowed)
            }
            if allowed {
                return nil
            }
            return domain.NewRBACError(domain.RBACErrPermissionDenied, "permission denied")
        }
        // auth-center 不可用 → 查缓存兜底（Fail Closed）
        // 日志记录降级事件
    }

    // 3. 兜底：本地内置角色 + JWT claims 权限（当前实现）
    if role, ok := domain.BuiltInRoles[rbacCtx.Role]; ok {
        for _, perm := range role.Permissions {
            if matchesPermission(perm, resource, action) {
                return nil
            }
        }
    }
    for _, perm := range rbacCtx.Permissions {
        if matchesPermissionString(perm, resource, action) {
            return nil
        }
    }

    return domain.NewRBACError(domain.RBACErrPermissionDenied, "permission denied")
}
```

#### 11.7.3 将 `/api/v1/auth/*` 从本地 handler 改为代理到 auth-center

当前 `internal/gateway/gateway.go` 中：

```go
// ❌ 当前实现：在 Gateway 本地运行 auth handler
authServer := authv1connect.NewAuthServiceServer(authzLayer)
_, authHandler := authv1connect.NewAuthServiceHandler(authServer)
mux.Handle("/api/v1/auth/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
    path := r.URL.Path
    if strings.HasPrefix(path, "/api/v1/auth/") {
        method := strings.TrimPrefix(path, "/api/v1/auth/")
        r.URL.Path = "/auth.v1.AuthService/" + method
    }
    g.authHandler.ServeHTTP(w, r)
}))
```

应改为：

```go
// ✅ 正确：Gateway 只做 proxy，auth handler 在 auth-center 里运行
authProxy := NewConnectProxy("auth", cfg.Authz.AuthCenterURL)
mux.Handle("/api/v1/auth/", g.authChain(authProxy))
```

这样 Login / Refresh / Validate 等请求都会转发到 auth-center，Gateway 不重复实现认证逻辑。

### 11.8 错误处理

| 场景 | HTTP Status | 响应体 | 处理策略 |
|------|-------------|--------|----------|
| auth-center 连接超时 | 503 | `{"error":"Auth service unavailable"}` | 查缓存 → miss → Fail Closed |
| auth-center 返回拒绝 | 403 | `{"error":"Permission denied"}` | 缓存拒绝结果（TTL 可稍短，如 2min） |
| auth-center 返回错误 | 503 | `{"error":"Auth service error"}` | 记录日志，降级处理 |
| Redis 缓存不可用 | — | — | 直接调用 auth-center，不中断请求 |
| JWT 本地解析失败 | 401 | `{"error":"Invalid or expired token"}` | 不调用 auth-center，直接拒绝 |

**日志规范**：

```json
{
  "time": "2026-01-01T00:00:00Z",
  "level": "WARN",
  "trace_id": "uuid",
  "user_id": "123",
  "event": "auth_center_degraded",
  "reason": "connection_timeout",
  "resource": "tags",
  "action": "read",
  "fallback": "cache_miss",
  "layer": "L3"
}
```

### 11.9 已知缺陷与改进 Checklist

| 缺陷 | 影响 | 建议改进 |
|------|------|----------|
| `RedisRBACCache` 未实现（TODO） | 缓存完全失效，每次 RBAC 都走本地计算 | 使用 `*redis.Client` 实现 `GetRBAC` / `SetRBAC` |
| RBAC 未调用 auth-center `CheckPermission` | 权限变更后 Gateway 无法感知（JWT claims 是签发时快照） | 接入 `PermissionServiceClient.CheckPermission`，缓存 miss 时调用 |
| `/api/v1/auth/*` 在 Gateway 本地运行 handler | 认证逻辑分散，与文档"禁止在 Gateway 本地运行 connect handler"冲突 | 删除本地 `AuthServiceServer`，改为 proxy 到 auth-center |
| 无降级策略 | 接入 auth-center 后，其宕机会导致所有请求失败 | 实现缓存兜底 + Fail Closed |
| 无熔断保护 | auth-center 故障时可能持续雪崩 | 为 auth-center 添加 Circuit Breaker（复用现有 `CircuitBreakerService`） |
| Gateway 和 auth-center proto 定义不一致 | `api-gateway/api/auth/v1/auth.proto` 与 `auth-center2/auth/v1/auth.proto` 字段不完全一致 | 统一使用 auth-center 的 proto 定义，Gateway 不维护独立副本 |




---

## 十二、Gateway 与 auth-center 的权限校验对接（架构总览）

> 本章描述 Gateway 如何调用 auth-center 完成权限校验，包括**当前现状**与**预期架构**。

### 12.1 当前现状：Gateway 本地完成鉴权

**当前代码中，Gateway 的所有鉴权逻辑都在本地完成，没有调用 auth-center。**

#### Token 校验（`authz.ValidateToken`）

```go
// api-gateway/internal/authz/authz.go
func (a *Authz) ValidateToken(ctx context.Context, token string) (*domain.TokenClaims, error) {
    // 1. 本地 HMAC-JWT 解析（使用配置项 jwt_secret）
    claims := &domain.TokenClaims{}
    _, err := jwt.ParseWithClaims(token, claims, func(t *jwt.Token) (interface{}, error) {
        return a.jwtSecret, nil
    })
    
    // 2. 本地 Redis 查 JTI 黑名单
    if a.isBlacklisted(ctx, claims.JTI) {
        return nil, errors.New("token blacklisted")
    }
    
    return claims, nil
}
```

**未调用 auth-center。** Token 的签发和校验都由 Gateway 本地完成。

#### RBAC 鉴权（`rbacAuth.Authorize`）

```go
// api-gateway/internal/service/rbac.go
func (a *RBACAuthorizer) Authorize(ctx context.Context, rbacCtx *domain.RBACContext, resource, action string) error {
    // 1. admin 硬编码放行
    if rbacCtx.Role == "admin" { return nil }
    
    // 2. 查本地 BuiltInRoles（内存 map）
    if role, ok := domain.BuiltInRoles[rbacCtx.Role]; ok {
        if matchesPermission(role.Permissions, resource, action) {
            return nil
        }
    }
    
    // 3. 查 JWT Token 自身携带的 permissions 字段
    for _, perm := range rbacCtx.Permissions {
        if matchesPermissionString(perm, resource, action) {
            return nil
        }
    }
    
    return errors.New("permission denied")
}
```

**未调用 auth-center。** 权限来源三处：① admin 硬编码；② 本地 `BuiltInRoles` map；③ JWT claims 自带的 `permissions`。

### 12.2 预期架构：Gateway 调用 auth-center 校验

**设计目标**：Gateway 只负责"入口认证"（校验 Token 签名、提取 UserID），**权限判定**应交给 auth-center（权限中心）。

#### 方案 A：Gateway Proxy + auth-center 本地鉴权（推荐）

```
前端 ──→ Gateway ──→ auth-center（connect proxy）
              ↑           ↓
         [校验Token]   [查DB/Redis判定权限]
              │           ↓
              │      返回 200/403
              │           ↓
              └──── 继续代理到业务后端
```

**实现方式**：

1. **移除 Gateway 本地 auth handler**，改为 proxy 到 auth-center：

```go
// gateway.go registerRoutes
// ❌ 当前：本地 handler
// mux.Handle("/api/v1/auth/", authHandler)

// ✅ 预期：proxy 到 auth-center
authProxy := NewConnectProxy("auth", "http://auth-center:8080")
mux.Handle("/api/v1/auth/", g.authChain(authProxy))
```

2. **auth-center 挂载 PermissionService handler**：

```go
// auth-center2/cmd/auth-center/main.go
permissionServer := &PermissionServiceServer{db: entClient}
permissionHandler := authv1connect.NewPermissionServiceHandler(permissionServer)
mux.Handle("/auth.v1.PermissionService/", permissionHandler)
```

3. **Gateway 的 RBAC 拦截器调用 auth-center `CheckPermission`**：

```go
// Gateway 内部 RBAC 拦截器（在 proxy 前执行）
func (g *Gateway) rbacInterceptor(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // 1. 从 context 取已认证的用户信息
        userID := r.Context().Value("userID").(string)
        role := r.Context().Value("role").(string)
        
        // 2. 调用 auth-center 校验权限
        // 方式 1：HTTP/Connect Client 调用
        allowed, err := g.authzClient.CheckPermission(r.Context(), &pb.CheckPermissionRequest{
            UserId:   userID,
            Resource: serviceName,
            Action:   action,
        })
        if err != nil || !allowed.Allowed {
            http.Error(w, "Permission denied", http.StatusForbidden)
            return
        }
        
        next.ServeHTTP(w, r)
    })
}
```

#### 方案 B：Gateway 本地 Token 校验 + auth-center 权限查询

如果 Token 校验必须在 Gateway 完成（减少一次网络调用）：

```
前端 ──→ Gateway ──→ [本地校验JWT] ──→ [调用auth-center CheckPermission] ──→ 业务后端
```

**实现方式**：

1. Gateway 本地解析 JWT（提取 UserID、Role）
2. Gateway 通过 **Connect/HTTP Client** 调用 auth-center `CheckPermission`
3. auth-center 查数据库/Redis，返回是否有权限
4. Gateway 根据返回结果决定放行或返回 403

```go
// api-gateway 初始化 auth-center client
authClient := authv1connect.NewAuthServiceClient(
    http.DefaultClient,
    "http://auth-center:8080",
)

// RBAC 拦截器中调用
resp, err := authClient.CheckPermission(ctx, connect.NewRequest(&pb.CheckPermissionRequest{
    UserId:   userID,
    Resource: "users",
    Action:   "read",
}))
```

### 12.3 auth-center 需要暴露的接口

auth-center 的 `api/auth/v1/permission.proto` 已定义以下服务，但**服务端未挂载**：

```protobuf
service PermissionService {
  rpc CheckPermission(CheckPermissionRequest) returns (CheckPermissionResponse);
  rpc GetUserPermissions(GetUserPermissionsRequest) returns (GetUserPermissionsResponse);
  rpc AssignRole(AssignRoleRequest) returns (AssignRoleResponse);
  rpc RevokeRole(RevokeRoleRequest) returns (RevokeRoleResponse);
}

message CheckPermissionRequest {
  string user_id = 1;
  string resource = 2;
  string action = 3;
}

message CheckPermissionResponse {
  bool allowed = 1;
  repeated string permissions = 2;
}
```

**待实现**：在 `auth-center2/cmd/auth-center/main.go` 中注册 `PermissionService` handler。

### 12.4 当前存在的问题

| 问题 | 现状 | 影响 |
|------|------|------|
| Gateway 本地运行 auth handler | `authv1connect.NewAuthServiceServer` 在 gateway 本地 | 路径冲突（`/api/v1/auth/` 被截获），auth-center 收不到请求 |
| auth-center 未挂载 Connect handler | `main.go` 未 `RegisterAuthServiceServer` / `RegisterPermissionServiceServer` | 外部无法通过 Connect/gRPC 调用 auth-center |
| Gateway RBAC 未调用 auth-center | `rbacAuth.Authorize` 查本地 BuiltInRoles | 权限数据与 auth-center DB 可能不一致 |
| JWT 签发与校验都在 Gateway | `jwt_secret` 只在 Gateway 配置 | auth-center 无法独立签发/刷新 Token |

### 12.5 落地路径

| 步骤 | 改动 | 负责项目 |
|------|------|----------|
| 1 | auth-center2 注册 `PermissionService` handler | auth-center2 |
| 2 | auth-center2 注册 `AuthService` handler（Login/Refresh/Validate） | auth-center2 |
| 3 | Gateway 移除本地 auth handler，改为 proxy 到 auth-center | api-gateway |
| 4 | Gateway 初始化 auth-center Connect client | api-gateway |
| 5 | Gateway RBAC 拦截器调用 auth-center `CheckPermission` | api-gateway |
| 6 | JWT `jwt_secret` 统一由 auth-center 管理，Gateway 只读取 | 两项目同步 |

### 12.6 内网调用约定

Gateway 与 auth-center 之间的调用**必须**走内网：

```yaml
# docker-compose.dev.yml
gateway → auth-center:8080
```

**禁止**外网直接访问 auth-center。auth-center 的 `8080` 端口仅在 docker-compose 中暴露给宿主机（方便后端调试），生产环境中**不**对外暴露。

---

## 附录：前后端对接速查表

| 事项 | Gateway 负责 | SDK 负责 | 后端负责 |
|------|-------------|----------|----------|
| baseURL 配置 | `http://localhost:8082` | 读取 `.env` | 不处理 |
| Transport | — | `createConnectTransport` | — |
| JSON / Binary 切换 | 透明转发 | `useBinaryFormat` | 自动识别 Content-Type |
| Token 注入 | — | SDK interceptor | — |
| Token 校验 | ✅ 校验签名/过期 | — | ❌ 不校验 |
| RBAC 鉴权 | ✅ 按 role/permission | — | ❌ 不鉴权 |
| RateLimit | ✅ ClientIP 限速 | — | ❌ 不限速 |
| XSS 防护头 | ✅ 统一注入 | — | ❌ 不设置 |
| Audit 日志 | ✅ 记录全链路 | — | ❌ 不记录 |
| 获取当前用户 | 注入 `X-User-ID` | — | 读取 `X-User-ID` |
| 错误响应格式 | 统一 401/403/429 | 拦截器处理 | 返回业务错误 |
