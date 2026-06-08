# task_005

## ⚠️ 重要提示（Agent 必读）

**当前位置**: `.long-run-agent/tasks/task_005.md`（任务描述文件）

**工作目录**: 项目根目录（`.long-run-agent` 的同级目录）

**产出物**: 请在项目根目录或适当子目录创建交付物

**这是配置文件**，不是最终产出！

## 描述

Phase 4 切面 4（业务域划分）+ 切面 5（架构总览）


## 需求 (requirements)

切面4：5 业务域方块图 DomainMap（数据采集橙/数据资产蓝/业务应用绿/基础设施深灰/平台管理紫）；切面5：4 层 MermaidLayeredGraph（L5入口/L3鉴权/L4业务/L1数据）+ 鉴权管理后台+手机控制侧栏；API 网关双视角说明；两个切面顶部 Banner



## 验收标准 (acceptance)


- 切面4 5 域色块齐全，配色与 11.3 表一致；切面5 4 层 + 侧栏与 architecture.md 一致；Banner 解释'为什么分层'




## 交付物 (deliverables)

- `src/components/DomainMap.tsx`
- `src/components/MermaidLayeredGraph.tsx`
- `src/data/domains.json`



## 设计方案 (design)

DomainMap 用 5 个大色块 flex 布局；MermaidLayeredGraph 用 4 个 div 堆叠 + 连线；侧栏用 absolute 浮在右下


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