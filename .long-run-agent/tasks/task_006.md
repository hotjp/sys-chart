# task_006

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_006.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 5 打磨：跨切面穿越 + 暗色模式 + 全局搜索 + 首屏引导


## 需求 (requirements)

跨切面穿越链接（Drawer'在别的视图里看它'覆盖 5 切面，切面切换时节点高亮保留）；暗色模式切换；全局搜索服务名/能力/标签；CEO 4 步走首屏 onboarding 卡片



## 验收标准 (acceptance)


- Drawer 内 5 链接齐全，未涉及的置灰显示'未涉及'；暗色模式全站覆盖；Cmd+K 唤起搜索；首屏 4 步卡片可关闭




## 交付物 (deliverables)

- `src/hooks/useTheme.ts`
- `src/components/ThemeToggle.tsx`
- `src/components/GlobalSearch.tsx`
- `src/components/OnboardingCard.tsx`



## 设计方案 (design)

用 ThemeProvider 切 dark class；搜索用简单 includes 匹配 services.json；onboarding 用 localStorage 记录已关闭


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