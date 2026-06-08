/**
 * vite-plugins/docs-watcher.ts
 *
 * 任务 task_007_01：监听 docs/ 与 src/raw-docs/，变化时自动重跑解析器
 * (scripts/parse-docs.mjs)，并把更新后的 services.json 推送给浏览器 HMR。
 *
 * 设计要点：
 *   1. 使用 chokidar 监听两个目录下的 *.md（忽略 node_modules / .git）
 *   2. 用 lodash-style 的简易 debounce 把 1 秒内的多次变更合并
 *   3. 监听 src/data/services.json 不在职责内（解析器会写它，Vite 自带 file watcher
 *      已经会触发 services.json 的 HMR）
 *   4. 失败不抛出，只打日志，避免阻塞 dev server
 */

import type { Plugin, ViteDevServer } from 'vite';
import chokidar from 'chokidar';
import type { FSWatcher } from 'chokidar';
import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const WATCH_GLOBS = [
  path.join(ROOT, 'docs'),
  path.join(ROOT, 'src', 'raw-docs'),
];

const DEBOUNCE_MS = 1000;

/** 简易 debounce：把 N ms 内的多次调用合并成一次 */
function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): T {
  let timer: NodeJS.Timeout | null = null;
  return ((...args: any[]) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, ms);
  }) as T;
}

/** 同步执行 `npm run parse`，捕获 stdout/stderr */
function runParse(): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    // 使用本仓库的 npm script，比直接 node 调用更符合 package.json 的定义
    const child = spawn('npm', ['run', '--silent', 'parse'], {
      cwd: ROOT,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => {
      const s = chunk.toString();
      out += s;
      process.stdout.write(`[parse] ${s}`);
    });
    child.stderr.on('data', (chunk) => {
      const s = chunk.toString();
      err += s;
      process.stderr.write(`[parse:err] ${s}`);
    });
    child.on('close', (code) => resolve({ code: code ?? -1, out, err }));
    child.on('error', (e) => resolve({ code: -1, out, err: err + String(e) }));
  });
}

/** 把多个文件路径去重成一行提示 */
function summarize(paths: string[]): string {
  const uniq = Array.from(new Set(paths));
  if (uniq.length <= 3) return uniq.map((p) => path.relative(ROOT, p)).join(', ');
  return `${uniq.slice(0, 3).map((p) => path.relative(ROOT, p)).join(', ')} … (+${uniq.length - 3})`;
}

/**
 * Vite 插件：docs/ + src/raw-docs/ watcher
 */
export default function docsWatcher(): Plugin {
  let watcher: FSWatcher | null = null;
  let serverRef: ViteDevServer | null = null;

  const trigger = debounce(async (changedPaths: string[]) => {
    const t0 = Date.now();
    serverRef?.config.logger.info(
      `[docs-watcher] 检测到 ${changedPaths.length} 处文档变更（${summarize(changedPaths)}），开始重跑解析…`,
      { timestamp: true },
    );
    const result = await runParse();
    const ms = Date.now() - t0;
    if (result.code === 0) {
      serverRef?.config.logger.info(
        `[docs-watcher] 解析完成（${ms} ms），services.json 已更新，HMR 即将刷新`,
        { timestamp: true },
      );
      // 解析器写了 services.json，Vite 自带的 file watcher 会触发 HMR，无需手动 send
    } else {
      serverRef?.config.logger.error(
        `[docs-watcher] 解析失败（exit=${result.code}，${ms} ms），请检查上面的输出`,
        { timestamp: true },
      );
    }
  }, DEBOUNCE_MS);

  return {
    name: 'docs-watcher',
    apply: 'serve', // 只在 dev server 跑，不影响 build

    configureServer(server) {
      serverRef = server;

      watcher = chokidar.watch(WATCH_GLOBS, {
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/dist/**',
          '**/.DS_Store',
        ],
        ignoreInitial: true,
        awaitWriteFinish: {
          stabilityThreshold: 300,
          pollInterval: 100,
        },
      });

      const handle = (relPath: string) => {
        if (!relPath.endsWith('.md')) return;
        trigger([relPath]);
      };

      watcher
        .on('add', handle)
        .on('change', handle)
        .on('unlink', handle)
        .on('ready', () => {
          server.config.logger.info(
            `[docs-watcher] 已启动监听：docs/ 与 src/raw-docs/（*.md 变更会在 ${DEBOUNCE_MS} ms 后自动重跑解析）`,
            { timestamp: true },
          );
        })
        .on('error', (err: unknown) => {
          server.config.logger.error(`[docs-watcher] 监听异常：${String(err)}`);
        });

      // 关键：清理监听器，否则父进程退出后 chokidar 会让进程挂着不退
      const closeWatcher = () => {
        if (watcher) {
          void watcher.close();
          watcher = null;
        }
      };
      server.httpServer?.once('close', closeWatcher);
    },

    // 关闭钩子兜底：configureServer 没跑（被 build 调用）也安全
    async closeBundle() {
      if (watcher) {
        await watcher.close();
        watcher = null;
      }
    },
  };
}
