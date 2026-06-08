# task_004

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_004.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 3 切面 2（多角色多场景）+ 切面 3（未来提效场景）


## 需求 (requirements)

切面2：5 角色 × 9 服务矩阵 RoleServiceMatrix（●直接/○间接/—无）；角色典型场景入口跳切面3；切面3：4 张 FutureEfficiencyCard（接入新业务线/新增数据源/新增标签规则/权限策略调整）；卡片展开完整流程对比，每步关联切面1阶段；两个切面顶部 Banner



## 验收标准 (acceptance)


- 切面2 矩阵 5×9 全填充无遗漏；切面3 4 张卡片展示过去/未来/关键节省；卡片展开可看到步骤与链路阶段映射




## 交付物 (deliverables)

- `src/components/RoleServiceMatrix.tsx`
- `src/components/FutureEfficiencyCard.tsx`
- `src/data/scenarios.json`



## 设计方案 (design)

矩阵用 CSS grid 5行9列；卡片用左右两栏对比（过去 vs 未来），展开后追加步骤条指向链路阶段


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