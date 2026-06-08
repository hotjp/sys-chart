/**
 * src/raw-docs/index.ts
 *
 * 把 9 篇中台服务设计文档（docs/*.md）以原文字符串形式批量加载到前端运行时，
 * 给后续解析器（task_001_03+）做 Markdown 解析 / 元数据抽取使用。
 *
 * - 用 Vite 的 `import.meta.glob`（eager + raw），一行加载所有 .md
 * - 启动期校验数量 = 9（与 docs/ 目录源文件数一致）
 * - 不修改源文档（docs/ 是只读输入）
 */

export interface RawDoc {
  /** 文件名（含扩展名），如 "tag-sense.md" */
  filename: string
  /** Markdown 原文 */
  content: string
}

const EXPECTED_COUNT = 9

// Vite 推荐方式：eager + raw，import 直接拿到字符串
const modules = import.meta.glob<string>('./*.md', { eager: true, query: '?raw', import: 'default' })

const docs: RawDoc[] = Object.entries(modules)
  .map(([path, content]) => {
    // path 形如 './tag-sense.md'，取 basename
    const filename = path.replace(/^\.\//, '')
    return { filename, content }
  })
  .sort((a, b) => a.filename.localeCompare(b.filename))

// 启动期校验
if (docs.length !== EXPECTED_COUNT) {
  const list = docs.map((d) => d.filename).join(', ')
  throw new Error(
    `[raw-docs] 期望加载 ${EXPECTED_COUNT} 篇 md，实际加载 ${docs.length} 篇: ${list}`,
  )
}

/** 按文件名索引的文档 Map，便于 O(1) 查询 */
export const rawDocsByName: Readonly<Record<string, string>> = Object.freeze(
  docs.reduce<Record<string, string>>((acc, d) => {
    acc[d.filename] = d.content
    return acc
  }, {}),
)

/** 全部原始文档列表 */
export const rawDocs: readonly RawDoc[] = Object.freeze(docs)

/** 文档总数（启动期校验通过后 = EXPECTED_COUNT） */
export const rawDocCount: number = docs.length

// 命名导出：把每篇文档的原文也单独导出，方便按需引用
export const architecture = rawDocsByName['architecture.md']
export const GATEWAY_BEST_PRACTICES = rawDocsByName['GATEWAY_BEST_PRACTICES.md']
export const authCenter = rawDocsByName['auth-center.md']
export const crawlerPlatform = rawDocsByName['crawler-platform.md']
export const dataService = rawDocsByName['data-service.md']
export const opinionService = rawDocsByName['opinion-service.md']
export const phoneControl = rawDocsByName['phone-control.md']
export const publicOpinionScheduler = rawDocsByName['public_opinion_scheduler.md']
export const tagSense = rawDocsByName['tag-sense.md']

export default rawDocs
