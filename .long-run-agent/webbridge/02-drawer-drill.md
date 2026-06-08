# Web桥检查 #2：Drawer 5 级下钻交互
日期：2026-06-08
截图：02a-drawer-l1.png / 02b-drawer-l2.png / 02c-drawer-l3.png

## 验证环境
- dev server: `npx vite --port 5181 --strictPort`（进程已结束）
- 浏览器自动化: Kimi WebBridge v1.9.14 / extension v1.9.13
- Session: `task_009_02`

## 操作序列
1. `navigate http://localhost:5181/`（newTab）→ 进入「切面 1 数据流转」
2. 关闭 onboarding 引导卡（@e14）
3. 点击「标签感知」服务卡（@e11）→ Drawer L1 出现，URL `?service=tag-sense&level=1`
4. 截图 → `02a-drawer-l1.png`
5. 点击 L2 入口按钮（aria-label "看它在数据流里怎么连"）→ URL `?service=tag-sense&level=2`
6. 截图 → `02b-drawer-l2.png`
7. 点击 L3 入口按钮（aria-label "看技术细节"）→ URL `?service=tag-sense&level=3`
8. 截图 → `02c-drawer-l3.png`
9. 点击 L4 入口按钮（aria-label "看原始设计文档"）→ `window.open('/src/raw-docs/tag-sense.md', '_blank', 'noopener,noreferrer')`

## 验证结果
- [x] 点 tag-sense → Drawer L1 显示
  - DOM 检查：`aside[data-service-id="tag-sense"]` 渲染成功
  - L1 section `aria-label="L1 业务"`，正文含：
    - 所属链路阶段：5 / 7（标签化，舆情判断核心）
    - 所属业务域：数据资产域
    - 中台角色：全平台标签权威源…
    - 接入它能省什么（4 条 bullet）
- [x] 展开 L2 → URL `?level=2`
  - L2 section `data-level="2"` 出现（`l2Visible: true`），呈现「上游/当前/下游」三段图
- [x] 展开 L3 → URL `?level=3`
  - L3 section `data-level="3"` 出现，正文含「技术栈 / 关键流程 / 端口」三块
- [x] 点 L4 → 新 Tab 打开 docs/tag-sense.md
  - 拦截 `window.open` 捕获到调用：`{url:'/src/raw-docs/tag-sense.md', target:'_blank', features:'noopener,noreferrer'}`
  - 直链 `http://localhost:5181/src/raw-docs/tag-sense.md` 返回 HTTP 200
  - 按钮 `title="将打开 docs/tag-sense.md 原始文档（新 Tab）"`
  - 注：kimi-webbridge 的 `list_tabs` 只列当前 session 内的标签页，合成 `click` 触发的 `window.open` 新标签不在 session 内，故未在 tab 列表中观察到；但调用链与 URL 均已验证。

## 发现问题
无

## 结论
PASS
