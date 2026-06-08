/**
 * Markdown 解析器（纯 Node + TypeScript，零依赖）
 *
 * 设计目标：覆盖 src/raw-docs/ 下 9 篇中台业务服务设计文档，
 * 抽取「服务名 / 定位 / 核心能力 / 技术栈 / 依赖」5 个维度。
 *
 * 约束：
 *   - 不引第三方 markdown 库（先 regex 实现，复杂场景后续优化）
 *   - 解析失败抛带「文件名 + 章节」的 Error
 *   - 不修改 src/data/services.json
 *
 * 用法：
 *   import { parseAll, parseFile } from './mdParser.js';
 *   const services = parseAll('src/raw-docs');
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ServiceRaw, TechItem, KeyFlow } from './types.js';

// ============================================================
// 标题 / 章节 / 段落工具
// ============================================================

/** 匹配 H1：行首的单个 # 后跟空格 + 文本；含可能的前置空白 */
const H1_RE = /^#\s+(.+?)\s*$/;

/** 匹配 H2~H6：2~6 个 # 后跟空格 + 文本；捕获级别与文本 */
const HEADING_RE = /^(#{2,6})\s+(.+?)\s*$/;

/** Bullet 项：以 - / * / + 起头，允许多余空白；捕获正文 */
const BULLET_RE = /^\s*[-*+]\s+(.+?)\s*$/;

/** 有序列表：1. 2. ... 形式 */
const ORDERED_RE = /^\s*\d+\.\s+(.+?)\s*$/;

/** 表格行：以 | 起头并以 | 收尾 */
function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.startsWith('|') && t.endsWith('|') && t.length > 2;
}

/** Markdown 表格分隔行：| --- | --- | ... | */
const TABLE_SEP_RE = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/;

/** 代码块 fence ``` 或 ~~~ */
const CODE_FENCE_RE = /^(\s*)(`{3,}|~{3,})/;

/**
 * 章节节点（树形结构）。
 * 每个 H2 是一棵子树的根；其 body 只包含"直接子节之前"的行；
 * 子节按嵌套级别挂在 children 里。
 */
export interface SectionNode {
  level: number; // 2~6
  title: string;
  /** 该节标题之下、第一个直接子节之前的行（不含子节标题行） */
  body: string[];
  /** 直接子节（level + 1），按出现顺序 */
  children: SectionNode[];
  /** 原始行号（1-based，标题所在行） */
  startLine: number;
}

/**
 * 把 md 全文切成"树形章节"。
 * 跳过代码块内容；H1 在外层独立处理。
 */
export function splitSections(md: string): { h1: string; roots: SectionNode[]; h1Lead: string[] } {
  const lines = md.split(/\r?\n/);
  const roots: SectionNode[] = [];
  // 用栈维护当前路径：栈顶是 level 最深且 ≤ 当前行级别的节点
  const stack: SectionNode[] = [];
  let inCode = false;
  let fenceMarker = '';

  let h1 = '';
  let h1LineIdx = -1;
  // H1 与第一个 H2 之间的行（导语）
  const h1Lead: string[] = [];
  let afterH1 = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // ---- 代码块开关检测 ----
    const fenceMatch = line.match(CODE_FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[2][0];
      if (!inCode) {
        inCode = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inCode = false;
        fenceMarker = '';
      }
      // 代码块标记行不推入 body（也不进 h1Lead）
      continue;
    }
    if (inCode) continue;

    // ---- H1 ----
    if (!h1) {
      const m = line.match(H1_RE);
      if (m) {
        h1 = m[1];
        h1LineIdx = i;
        afterH1 = true;
        continue;
      }
    }

    // ---- H2~H6 ----
    const hm = line.match(HEADING_RE);
    if (hm) {
      const level = hm[1].length;
      const title = hm[2].trim();
      if (level < 2) {
        // H1 之类已经在外层处理过；这里再遇到 H1 直接忽略
        continue;
      }
      // 弹栈：找到第一个 level < 当前级别的节点作为父
      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      const node: SectionNode = {
        level,
        title,
        body: [],
        children: [],
        startLine: i + 1,
      };
      if (stack.length === 0) {
        roots.push(node);
      } else {
        stack[stack.length - 1].children.push(node);
      }
      stack.push(node);
      // 遇到第一个 H2+ 时停止收集 h1Lead
      afterH1 = false;
      continue;
    }

    // ---- 普通行 ----
    if (afterH1) {
      h1Lead.push(line);
    } else if (stack.length > 0) {
      stack[stack.length - 1].body.push(line);
    }
  }

  // 抑制未使用告警
  void h1LineIdx;
  return { h1, roots, h1Lead };
}

// ============================================================
// 标题分类：定位 / 核心能力 / 技术栈 / 依赖
// ============================================================

/** 定位标题关键词（按优先级排序） */
const POSITIONING_KEYS = [
  '一句话定位',
  '系统定位',
  '项目定位',
  '核心定位',
  '项目概述',
  '系统概述',
  '文档定位',
  '背景',
  '目标',
  '定位',
];

/** 核心能力标题关键词 */
const CAPABILITY_KEYS = ['核心能力', '能力清单', '能力'];

/** 技术栈标题关键词 */
const TECH_KEYS = ['技术栈', '技术选型', '技术栈定义'];

/** 依赖标题关键词 */
const DEPENDENCY_KEYS = ['外部依赖', '上下游依赖', '依赖'];

/**
 * 关键流程标题关键词（按优先级排序；匹配时取 substring）
 * - 5 个任务指定关键词：核心流程 / 关键流程 / 时序 / 业务流程 / 流程图
 * - 额外补「流程」作为兜底：抓所有以"流程"结尾的子章节标题
 *   （如「任务创建流程」「手动打标流程」），这些是真正带步骤的子流程
 */
const KEY_FLOW_KEYS = ['核心流程', '关键流程', '业务流程', '流程图', '时序', '流程'];

/**
 * 在树中按关键词查找首个匹配的 SectionNode。
 * 匹配策略：完全匹配 > 子串匹配（按 keys 顺序）。
 * 搜索顺序：先根，根内再深度优先子节（保持文档顺序）。
 */
function findSection(roots: SectionNode[], keys: string[]): SectionNode | undefined {
  // 第一轮：完全匹配
  for (const key of keys) {
    const hit = dfsFind(roots, (n) => n.title === key);
    if (hit) return hit;
  }
  // 第二轮：子串匹配
  for (const key of keys) {
    const hit = dfsFind(roots, (n) => n.title.includes(key));
    if (hit) return hit;
  }
  return undefined;
}

function dfsFind(
  nodes: SectionNode[],
  pred: (n: SectionNode) => boolean,
): SectionNode | undefined {
  for (const n of nodes) {
    if (pred(n)) return n;
    const sub = dfsFind(n.children, pred);
    if (sub) return sub;
  }
  return undefined;
}

/**
 * 把 SectionNode 的 body 与所有后代节点的 body 平铺成一行数组。
 * 这样定位/能力/技术栈/依赖就能跨层级搜索。
 */
function flattenBody(node: SectionNode): string[] {
  const out: string[] = [...node.body];
  for (const c of node.children) {
    out.push(...flattenBody(c));
  }
  return out;
}

// ============================================================
// 段落 / 列表 / 表格内容提取
// ============================================================

/**
 * 提取"第一个非空段落"。
 * 段落定义：一行或多行连续的非空、非列表、非代码、非标题文本。
 * 遇到空行、bullet、表格、heading 即终止。
 */
function extractFirstParagraph(body: string[]): string {
  const buf: string[] = [];
  let started = false;
  for (const raw of body) {
    const line = raw.trim();
    if (!started) {
      if (line === '') continue;
      if (TABLE_SEP_RE.test(line)) continue;
      if (BULLET_RE.test(raw) || ORDERED_RE.test(raw)) continue;
      if (isTableRow(line)) continue;
      started = true;
    }
    if (line === '') break;
    if (TABLE_SEP_RE.test(line)) break;
    if (BULLET_RE.test(raw) || ORDERED_RE.test(raw)) break;
    if (isTableRow(line)) break;
    buf.push(stripInlineMd(line));
  }
  return buf.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * 提取 bullet + 有序列表的所有正文；自动去重、去空、保持顺序。
 */
function extractBulletList(body: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of body) {
    let m = raw.match(BULLET_RE);
    if (!m) m = raw.match(ORDERED_RE);
    if (!m) continue;
    const text = stripInlineMd(m[1]).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

/**
 * 提取 KV 形式的技术栈条目。
 * 支持两种格式：
 *   A. `**类别**：`value` 说明`  （如 `**语言**：Go + ...`）
 *   B. 表格行 `| 类别 | value | 说明 |`，其中：
 *      - 类别允许带 ** 加粗（**API 协议**）
 *      - value 可以用 ` 包裹，也可裸写
 *      - 列数 2~4 都可
 *
 * 解析失败时返回 []，不抛错（技术栈可能缺）。
 */
function extractTechStack(body: string[]): TechItem[] {
  const out: TechItem[] = [];
  const seen = new Set<string>();

  const pushItem = (category: string, value: string, raw: string) => {
    const cat = category.trim();
    const val = value.trim();
    if (!cat || !val) return;
    const key = cat + '||' + val;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ category: cat, value: val, raw: raw.trim() });
  };

  for (const raw of body) {
    const line = raw.trim();
    if (!line) continue;
    if (TABLE_SEP_RE.test(line)) continue;

    // ---- 表格行 ----
    if (isTableRow(line)) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => stripInlineMd(c).trim());
      if (cells.length < 2) continue;
      const [cat, val, ...rest] = cells;
      if (!cat || !val) continue;
      // value 含中文说明但超过 80 字 → 当说明而非技术值，跳过
      if (val.length > 80) continue;
      // 跳过明显是"决策项 / 术语 / 接口"的非技术栈行
      if (cat === '类别' || cat === '维度' || cat === '决策项') continue;
      const tail = rest.length ? '（' + rest.join(' / ').trim() + '）' : '';
      pushItem(cat, val, line + (tail ? ' ' + tail : ''));
      continue;
    }

    // ---- 加粗前缀 KV：`**语言**：Go + ...` ----
    const kv = line.match(/^\*\*([^*]+?)\*\*\s*[:：]\s*(.+)$/);
    if (kv) {
      pushItem(kv[1], kv[2], line);
      continue;
    }
  }

  return out;
}

/**
 * 去掉行内 Markdown 装饰：粗体 / 斜体 / 代码块 / 链接中括号 / 链接 URL
 * 不破坏中文 / 标点。
 */
function stripInlineMd(s: string): string {
  return s
    .replace(/`+/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ');
}

// ============================================================
// 关键流程：标题包含 KEY_FLOW_KEYS，body 里的有序列表作为步骤
// ============================================================

/**
 * 抽取 body 里的有序列表（1. 2. 3. ...），按出现顺序、去空、去重。
 * 不会和 bullet 列表（- * +）冲突，只匹配纯有序列表。
 */
function extractOrderedSteps(body: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of body) {
    const m = raw.match(ORDERED_RE);
    if (!m) continue;
    const text = stripInlineMd(m[1]).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

/**
 * 在 section 树中找所有「标题含 KEY_FLOW_KEYS」的节点（任意 level），每个
 * 节点的 body 里的有序列表单独作为一个 KeyFlow。
 * 步骤文案与原文档一致：原样提取 stripInlineMd 后的 1./2./3. 列表项。
 * 解析失败时返回 []，不抛错。
 */
function extractKeyFlows(roots: SectionNode[]): KeyFlow[] {
  const out: KeyFlow[] = [];
  for (const root of roots) {
    collectKeyFlows(root, out);
  }
  return out;
}

function collectKeyFlows(node: SectionNode, out: KeyFlow[]): void {
  if (KEY_FLOW_KEYS.some((k) => node.title.includes(k))) {
    const steps = extractOrderedSteps(node.body);
    if (steps.length > 0) {
      out.push({ name: node.title, steps });
    }
  }
  for (const child of node.children) {
    collectKeyFlows(child, out);
  }
}

// ============================================================
// 服务名清洗
// ============================================================

/**
 * 清洗 H1 标题：
 *   - 去掉前缀 `[Demo]` / `[示例]` 等中括号标记
 *   - 去掉首尾破折号 - / — / –
 *   - 合并多余空白
 */
function cleanName(h1: string): string {
  return h1
    .replace(/^\s*\[(?:[Dd]emo|示例|样例|Sample)\]\s*/, '')
    .replace(/^[\s\-—–]+/, '')
    .replace(/[\s\-—–]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// 单文件解析
// ============================================================

/**
 * 解析单个 .md 文件 → ServiceRaw
 * 失败抛带文件名 + 章节的 Error。
 */
export function parseFile(filePath: string): ServiceRaw {
  if (!fs.existsSync(filePath)) {
    throw new Error(`[mdParser] 文件不存在: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    throw new Error(`[mdParser] 不是文件: ${filePath}`);
  }

  const md = fs.readFileSync(filePath, 'utf8');
  const { h1, roots, h1Lead } = splitSections(md);
  const base = path.basename(filePath);

  if (!h1) {
    throw new Error(`[mdParser] ${base}: 未找到 H1 标题`);
  }
  if (roots.length === 0) {
    throw new Error(`[mdParser] ${base}: 未找到任何 H2+ 章节`);
  }

  const name = cleanName(h1);
  if (!name) {
    throw new Error(`[mdParser] ${base}: H1 标题清洗后为空`);
  }

  // ---- 定位 ----
  const posSection = findSection(roots, POSITIONING_KEYS);
  let positioning = '';
  let positioningSource = '';
  if (posSection) {
    positioning = extractFirstParagraph(flattenBody(posSection));
    positioningSource = posSection.title;
  }
  // 回退：部分文档（phone-control）无定位章节，使用 H1 紧随的导语段落
  if (!positioning) {
    positioning = extractFirstParagraph(h1Lead);
    positioningSource = 'H1-lead';
  }
  if (!positioning) {
    const where = posSection ? `@${posSection.title}` : '';
    const where2 = positioningSource === 'H1-lead' ? '@H1-lead' : where;
    throw new Error(`[mdParser] ${base}${where2}: 定位段落为空`);
  }

  // ---- 核心能力（允许空） ----
  const capSection = findSection(roots, CAPABILITY_KEYS);
  const capabilities = capSection
    ? extractBulletList(flattenBody(capSection))
    : [];

  // ---- 技术栈（允许空） ----
  const techSection = findSection(roots, TECH_KEYS);
  const techStack = techSection ? extractTechStack(flattenBody(techSection)) : [];

  // ---- 依赖（允许空） ----
  const depSection = findSection(roots, DEPENDENCY_KEYS);
  const dependsOn = depSection ? extractBulletList(flattenBody(depSection)) : [];

  // ---- 关键流程（允许空） ----
  const keyFlows = extractKeyFlows(roots);

  const fileId = path.basename(filePath, path.extname(filePath));

  return {
    fileId,
    name,
    positioning,
    capabilities,
    techStack,
    dependsOn,
    keyFlows,
    sourcePath: filePath,
  };
}

// ============================================================
// 批量解析
// ============================================================

/**
 * 解析目录下所有 .md 文件，输出 ServiceRaw[]。
 * 跳过非 .md 文件；按文件名排序。
 */
export function parseAll(rawDocsDir: string): ServiceRaw[] {
  if (!fs.existsSync(rawDocsDir)) {
    throw new Error(`[mdParser] 目录不存在: ${rawDocsDir}`);
  }
  const stat = fs.statSync(rawDocsDir);
  if (!stat.isDirectory()) {
    throw new Error(`[mdParser] 不是目录: ${rawDocsDir}`);
  }

  const files = fs
    .readdirSync(rawDocsDir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort();

  if (files.length === 0) {
    throw new Error(`[mdParser] 目录下未发现 .md 文件: ${rawDocsDir}`);
  }

  const results: ServiceRaw[] = [];
  for (const f of files) {
    const full = path.join(rawDocsDir, f);
    results.push(parseFile(full));
  }
  return results;
}

// ============================================================
// CLI 入口：直接 node 跑打印 JSON
// ============================================================

// 通过 `npx tsx src/parser/mdParser.ts <dir>` 触发
const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  /mdParser\.(ts|mjs|js)$/.test(process.argv[1]);

if (isMainModule) {
  const dir = process.argv[2] ?? 'src/raw-docs';
  const out = parseAll(dir);
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(out, null, 2));
}
