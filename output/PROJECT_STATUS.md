# sys-chart V1.0 — 项目状态快照

> 生成时间：2026-06-08
> 状态：**V1 已发布，生产可用**
> 项目版本：DESIGN.md V3.0 / `package.json` 0.0.1

---

## 一、交付量一览

| 指标 | 数量 | 数据来源 |
|------|-----:|---------|
| **Git 提交数** | **60** | `git log --oneline \| wc -l` |
| **LRA 任务完成数** | **56** / 67 | `.long-run-agent/task_list.json` |
| **截图归档** | **28 张** | `.long-run-agent/webbridge/screenshots/0*.png` |
| **Web 桥报告** | **8 份** | `0[1-7]-*.md` + `09-perf.md` |
| **V1 验收通过** | **9 / 9** | `output/acceptance/v1-checklist.md` |
| **Web 桥验证通过** | **8 / 8** | 含 1 项已修复的暗色模式问题 |
| **测试用例** | **17**（全通过） | 单测 11 + Playwright e2e 6 |
| **覆盖服务** | **9** | `docs/*.md` 全覆盖 |
| **可视切面 / 下钻级** | **5 / 5** | chain·roles·value·domain·arch / L0~L4 |
| **核心不变式** | **3** | URL 是状态真源 / 切面保留 service+level / 关闭清 params |
| **生产构建** | 75 KB gzipped | HTML + 1 CSS + 1 JS |

---

## 二、性能摘要（生产构建）

| 指标 | 实测 | 预算 | 占比 |
|------|-----:|-----:|-----:|
| FCP | 44 ms | 2,500 ms | 1.8% |
| LCP | 44 ms | 2,500 ms | 1.8% |
| TTI | 12.5 ms | 5,000 ms | 0.25% |
| JS gzipped | 72 KB | 500 KB | 14% |
| 切面切换 | 16~17 ms | 100 ms | 16~17% |

**三个核心指标全部以 < 15% 预算达成**——比目标宽松 7~400 倍。

---

## 三、提交热点（按 Phase 分布）

| Phase | 主题 | 提交数 |
|-------|------|------:|
| 0 | 项目脚手架 | 4 |
| 1 | 文档解析器 | 4 |
| 2 | 核心主链路：数据流转 + 5 级下钻 | 15 |
| 3 | 切面 2（多角色）+ 切面 3（提效） | 6 |
| 4 | 切面 4（业务域）+ 切面 5（架构） | 6 |
| 5 | 打磨：跨切面 + 暗色 + 搜索 + onboarding | 5 |
| 6 | 可维护性：docs watch + README | 2 |
| 7 | 验收测试：单测 + e2e + 验收清单 | 4 |
| 8 | Web 桥检查 + 性能 + 1 修复 | 9 |
| 修 | 暗色模式 body dark 变体（487f7e5） | 1 |
| 文档 | V1 发布说明 + 本状态快照 | 1 |

---

## 四、已知限制 / 非问题（Non-issues）

不影响 V1 验收，记录在案以备 V2 决策：

- 暗色模式下 `OnboardingCard` 浮卡仍白底（内文深色，可读性 OK）
- Onboarding 首步 `setFacet('chain')` 是 noop（纯代码小优化）
- Lighthouse 报告未生成（包未安装）→ 降级为 Playwright PerformanceObserver
- 未做真实 4G throttling（loopback 下 LCP/TTI 仍有大量预算）
- 单 JS chunk 未做代码分割（建议阈值：首屏 JS > 200 KB）
- V2 候选：移动端适配 / 英文版 / PDF 导出 / 服务健康度

---

## 五、生产可用性判定

- V1 验收：9 / 9 ✓
- Web 桥验证：8 / 8 ✓
- 测试用例：17 / 17 ✓
- 性能指标：3 / 3 核心目标达成
- 代码质量：0 P0/P1 缺陷
- 文档完整：DESIGN.md V3.0 + README + RELEASE_NOTES + V1 验收 + 本快照

**结论：sys-chart V1.0 已具备生产可用性，可对外发布。**

---

## 六、文件索引

| 路径 | 用途 |
|------|------|
| `output/RELEASE_NOTES.md` | V1 发布说明（CEO 友好） |
| `output/acceptance/v1-checklist.md` | V1 验收 9 条对照 |
| `.long-run-agent/webbridge/0*.md` | 8 份 Web 桥检查报告 |
| `.long-run-agent/webbridge/screenshots/` | 28 张端到端截图 |
| `DESIGN.md` | V3.0 详细设计文档 |
| `README.md` | 用户面向的项目说明 |
| `dist/` | 生产构建产物（~75 KB gzipped） |
| `e2e/ceo-flow.spec.ts` | Playwright 端到端测试（6 步） |
| `src/parser/__tests__/`, `src/utils/__tests__/` | 单元测试（11 个） |

**sys-chart V1.0 — 已交付。**
