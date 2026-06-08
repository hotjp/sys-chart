# Web桥检查 #3：5 切面 Tab 切换 + URL 状态
日期：2026-06-08
截图：03a-chain.png ~ 03e-arch.png（含 03f 跨切面高亮辅助证据）

## 验证环境
- dev server: `npx vite --port 5182 --strictPort`（进程已结束）
- 浏览器自动化: Kimi WebBridge v1.9.14 / extension v1.9.13
- Session: `task_009_03_v2`（与 `task_009_03` 隔离以避开残留 5183/5184 旧 tab）

## 5 切面顺序（与 DESIGN.md §2 / §11.2 一致）
1. 数据流转 chain（默认）
2. 多角色多场景 roles
3. 未来提效场景 value
4. 业务域划分 domain
5. 架构总览 arch

## 操作序列 + URL 断言

| # | 操作 | URL 实际状态 | 截图 |
|---|------|-------------|------|
| 1 | 初始访问 `http://localhost:5182/` | `http://localhost:5182/`（无 params）<br/>banner: `service=∅ · level=0 · facet=chain` | 03a-chain.png |
| 2 | 点击「切面 2·多角色多场景」 | `?facet=roles`<br/>banner: `facet=roles` | 03b-roles.png |
| 3 | 点击「切面 3·未来提效场景」 | `?facet=value`<br/>banner: `facet=value` | 03c-value.png |
| 4 | 点击「切面 4·业务域划分」 | `?facet=domain`<br/>banner: `facet=domain` | 03d-domain.png |
| 5 | 点击「切面 5·架构总览」 | `?facet=arch`<br/>banner: `facet=arch` | 03e-arch.png |
| 6 | 回到 chain → 点「标签感知」服务卡 | `?service=tag-sense&level=1` | — |
| 7 | 切到 arch | `?service=tag-sense&level=1&facet=arch` | 03f-arch-with-tag-sense.png |

## 验证结果

- [x] 默认 chain
  - URL params: `{}`
  - banner 显式显示 `facet=chain`，Tab 1 黑底 + 金色下划线激活
- [x] roles → URL `?facet=roles`
  - 5×9 角色-服务矩阵渲染（5 角色 × 9 服务）
  - 切面 2 Tab 激活
- [x] value → URL `?facet=value`
  - 4 个价值场景卡（接入新业务线 / 新增数据源 / 新增标签规则 / 权限策略调整）
  - 切面 3 Tab 激活
- [x] domain → URL `?facet=domain`
  - 5 个业务域卡（采集 / 资产 / 应用 / 基础 / 管理）
  - 切面 4 Tab 激活
- [x] arch → URL `?facet=arch`
  - 5 层架构图（L1~L5）
  - 切面 5 Tab 激活
- [x] 选 service 后切 Tab → service+level 保留
  - 点 tag-sense → `?service=tag-sense&level=1`
  - 切到 arch → `?service=tag-sense&level=1&facet=arch`（service + level 不变，只换 facet）
  - 与 DESIGN.md §9.2 行为一致
- [x] 跨切面节点高亮（task_006_02）
  - arch 视图下，标签感知节点带金边外环
  - DOM 断言：`document.querySelectorAll('[data-highlighted="true"]')` count=1
  - class 包含 `ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold`
  - computed `box-shadow` 包含 `rgb(212, 175, 55)` 即 #D4AF37（concept-gold）
  - 03f 截图可直观看到金边包裹「标签感知 Tag Sense」卡

## 关联的其它检查
- Drawer 在 arch 视图仍保留打开（右侧抽屉可见 L1 业务信息 + 5 切面切换链接）
- Drawer 顶部「在别的视图里看它」当前项「在「架构总览」里看它」用金框高亮，与切面 Tab 视觉锚点（#D4AF37）一致

## 发现问题
无

## 结论
PASS
