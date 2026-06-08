# task_009

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_009.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Web 桥工具检查与优化：端到端可视检查 + 交互验证 + 修复 + 性能


## 需求 (requirements)

用 web-bridge 工具实操检查首屏 7 段流图、Drawer 5 级下钻、5 切面 Tab 切换+URL 状态、舆情双金框、暗色模式、CEO 4 步走引导；端到端可用性测试+截图归档；按发现的问题逐一修复；性能/资源加载优化



## 验收标准 (acceptance)


- 每项检查有截图证据；发现问题有修复 task 链接；性能指标（首屏 < 3s、TTI < 5s）达标；修复后回归测试过




## 交付物 (deliverables)

- `.long-run-agent/webbridge/0*.md`（9 份报告）
- `.long-run-agent/webbridge_issues.md`
- `.long-run-agent/webbridge/08-regression.md`



## 设计方案 (design)

用 kimi-webbridge 启浏览器逐项检查；问题清单入 .long-run-agent/webbridge_issues.md；性能用 Lighthouse 跑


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