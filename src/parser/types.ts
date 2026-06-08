/**
 * Markdown 解析器输出类型
 *
 * ServiceRaw 是从单篇 .md 抽取的"原始"结构化数据。
 * 后续 phase 会用 ServiceRaw + services.json 做关联、补全 id/domain/chain_stage。
 */

/** 技术栈 KV（语言 / 框架 / 存储 / 协议 / 其它） */
export interface TechItem {
  /** 类别键：语言 / 框架 / 存储 / 协议 / 中间件 / 工具 / 其它 */
  category: string;
  /** 值（短串，如 "Go"、"connect-go"、"PostgreSQL"、"HTTP/gRPC"） */
  value: string;
  /** 原始行（包含类别/值/说明） */
  raw: string;
}

/** 单个关键流程：H3/H4 标题包含「流程 / 时序 / 流程图 / 业务流程 / 核心流程 / 关键流程」等关键词的章节，body 里的有序列表作为步骤 */
export interface KeyFlow {
  /** 流程名（section 标题原样保留） */
  name: string;
  /** 步骤列表（来自该 section body 里的 1. 2. 3. 有序列表） */
  steps: string[];
}

/** 单篇 md 解析结果 */
export interface ServiceRaw {
  /** 来源文件名（basename，无后缀），如 "tag-sense" */
  fileId: string;
  /** H1 标题（去掉前缀 [Demo]、连字符等装饰） */
  name: string;
  /** 定位：首个 H2 段落的正文（去掉首尾空白） */
  positioning: string;
  /** 核心能力：核心能力章节下的 bullet 列表 */
  capabilities: string[];
  /** 技术栈：技术栈/技术选型章节的 KV 条目 */
  techStack: TechItem[];
  /** 依赖：依赖/外部依赖章节下的 bullet 列表（包含服务名和说明） */
  dependsOn: string[];
  /** 关键流程：从「核心流程 / 关键流程 / 业务流程 / 流程图 / 时序」等关键词章节自动抽取的有序步骤 */
  keyFlows: KeyFlow[];
  /** 源文件绝对路径（方便排错） */
  sourcePath: string;
}
