# Web桥检查 #5：暗色模式全站覆盖
日期：2026-06-08
截图：05a-light-chain.png ~ 05f-dark-arch.png

## 验证结果
- [x] 点 ThemeToggle → html.dark 出现（classList.contains("dark") === true）
- [ ] chain 切面暗色覆盖 — **FAIL**（body/main 仍为浅色 `#F8FAFC`）
- [ ] roles 切面暗色覆盖 — **FAIL**（同上）
- [ ] value 切面暗色覆盖 — **FAIL**（同上）
- [ ] domain 切面暗色覆盖 — **FAIL**（同上）
- [ ] arch 切面暗色覆盖 — **FAIL**（同上）
- [ ] 主背景深色（无大块白底残留） — **FAIL**（像素断言失败）
- [x] 刷新页面后 localStorage 持久 → 仍暗色（`localStorage.sys_chart_theme = "dark"`，`<html class="dark">` 保留）

## 像素断言结果（验收硬指标：bg 平均亮度 < 100/255）

| 截图 | 顶部 30% 平均亮度 | 中部 60% 平均亮度 | 是否 < 100 |
|------|------------------|-------------------|-----------|
| 05b-dark-chain   | 241.3 | 244.9 | ❌ |
| 05c-dark-roles   | 243.8 | 245.1 | ❌ |
| 05d-dark-value   | 241.9 | 246.9 | ❌ |
| 05e-dark-domain  | 242.4 | 230.4 | ❌ |
| 05f-dark-arch    | 243.7 | 243.4 | ❌ |

实测全部在 230~247 区间，远超暗色 100 阈值，等同浅色页面。

## 发现问题

### 主要缺陷：body / 全局画布缺少 `dark:` 变体

- 文件：`src/index.css:12-17`
- 当前实现：
  ```css
  body {
    @apply bg-canvas text-slate-800 antialiased;
  }
  ```
- 根因：`tailwind.config.js:22-24` 中 `canvas.DEFAULT = '#F8FAFC'`，且 `index.css` body 没有 `dark:bg-slate-900` 之类覆盖
- 现象：`<html class="dark">` 切换正常 → 组件级 `dark:text-slate-100`、`dark:bg-slate-800` 等生效 → 但 `<body>` 自身仍 `rgb(248,250,252)`
- 直接后果：H1 标题（`dark:text-slate-100`）变成白字落在白底上，肉眼几乎不可见；cards / 表格 / banner 等所有未自带 `dark:bg-*` 的容器仍显浅色

### 次要问题（视觉证据）
1. Header 区 H1 文字白底白字——不可读
2. 5 个切面（chain / roles / value / domain / arch）均存在大面积白底残留
3. CEO 4 步走 onboarding 浮卡为浅色（依赖浮卡内部样式，未带 `dark:` 变体）
4. URL state 行 `theme=dark` 文字色过浅，与浅色背景对比不足

## 建议修复（不在本任务范围内，仅作记录）

```css
/* src/index.css */
body {
  @apply bg-canvas text-slate-800 antialiased
         dark:bg-slate-900 dark:text-slate-100;
}
```

或扩大 `bg-canvas` 的 dark 变体：

```js
// tailwind.config.js
canvas: {
  DEFAULT: '#F8FAFC',
  dark: '#0F172A',  // slate-900
}
```

## 结论
**FAIL** — 暗色模式下主题切换机制（`useTheme`/`ThemeToggle`/localStorage）工作正常，但全局画布背景缺少 dark 变体，导致全站 5 切面均存在大块白底残留，文字与背景对比度严重不足，验收标准「无明显白底」未达成。
