# task_007

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_007.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 6 可维护性：docs watch + 新服务一键接入


## 需求 (requirements)

watch docs/ 文件变化自动重跑解析器；新增服务时只需在 docs 加一篇 + chain 配置中加一行



## 验收标准 (acceptance)


- 修改 docs/*.md 后 5 秒内 services.json 自动更新；新服务接入文档明确（README 步骤 ≤ 5 步）




## 交付物 (deliverables)

- `vite-plugins/docs-watcher.ts`
- `README.md`



## 设计方案 (design)

vite plugin 或 chokidar 监听 docs/；onChange 重跑解析脚本；接入文档写在 README 的'如何新增服务'章节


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