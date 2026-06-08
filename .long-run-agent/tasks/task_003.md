# task_003

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_003.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 2 核心主链路：数据流转 + 5 级下钻（最高优先级）


## 需求 (requirements)

切面1 7段式 DataFlowChain；阶段5+6 双金框舆情判断高亮；阶段7 客户终点显式方块+出口箭头；ServiceDrillDrawer 实现 L1业务/L2关系/L3技术/L4文档；L0 悬停 tooltip 自动生成；URL 保留 level=0~4；顶部5切面Tab；切面切换保留 service+level；Drawer 面包屑



## 验收标准 (acceptance)


- 首屏 3 秒内呈现完整 7 段数据流图；舆情判断双金框可见；客户终点方块显式；任一服务点开 Drawer 默认 L1；L1→L2→L3→L4 渐进展开不跳路由；URL 同步 level；切面切换 service+level 不丢




## 交付物 (deliverables)

- `src/components/DataFlowChain.tsx`
- `src/components/ServiceDrillDrawer.tsx`
- `src/components/FacetTabBar.tsx`
- `src/hooks/useServiceState.ts`



## 设计方案 (design)

DataFlowChain 用 flex 横排 7 段；金框 class 用 ring-2 ring-[#D4AF37] bg-[#FEF3C7]；Drawer 用右侧滑出 + 内嵌 L1/L2/L3 区块；URL 用 useSearchParams；Tab 用 5 个 FacetTab 组件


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