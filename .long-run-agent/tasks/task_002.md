# task_002

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_002.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 1 文档解析器：从 docs/*.md 自动抽取服务元数据


## 需求 (requirements)

自动抽取服务名/定位/能力/技术栈/依赖；自动生成 services.json 基础字段；role_in_midplatform/access_value/chain_stage 手工编纂；key_flows 半自动（解析+人工校对）



## 验收标准 (acceptance)


- 解析器对 8 篇 md 都能产出结构化数据；services.json 含全部自动+手填字段；解析器单测覆盖 8 篇




## 交付物 (deliverables)

- `scripts/parse-docs.mjs`
- `src/data/services.json`（含自动+手填字段）



## 设计方案 (design)

用 gray-matter + remark 解析；按 H1/H2 章节定位；服务卡片用 regex 抽 key:value；key_flows 用 H3 段落顺序生成


## 验证证据（完成前必填）

<!-- 标记完成前，请提供以下证据： -->

- [ ] **实现证明**: 简要说明如何实现
- [ ] **测试验证**: 如何验证功能正常（测试步骤/截图/命令输出）
- [ ] **影响范围**: 是否影响其他功能

### 测试步骤
1. 
2. 
3. 

### 验证结果
<!-- 粘贴验证截图、命令输出或测试结果 -->