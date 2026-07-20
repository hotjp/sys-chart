#!/usr/bin/env node
/**
 * serve.mjs — 中台业务全景（sys-chart）一键预览
 *
 * 把 dist 目录当静态站点起来，自动打开浏览器。
 * 不依赖任何第三方包，只用 Node 内置模块。
 *
 * 用法：
 *   1. 命令行：   node serve.mjs
 *   2. macOS：    双击 start.command
 *   3. Windows：  双击 start.bat
 *
 * 端口：默认 4173，被占用则自动顺延。
 * 停止：Ctrl+C（命令行）/ 关闭窗口（双击启动时）。
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { platform } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname; // dist 目录本身
const PREFERRED_PORT = Number(process.env.PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.ico':  'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.map':  'application/json',
};

/** 找第一个空闲端口（从 preferred 开始递增） */
function findOpenPort(preferred) {
  return new Promise((resolve, reject) => {
    const tryPort = (p) => {
      const tester = createServer();
      tester.once('error', (err) => {
        if (err.code === 'EADDRINUSE') tryPort(p + 1);
        else reject(err);
      });
      tester.once('listening', () => tester.close(() => resolve(p)));
      tester.listen(p, '127.0.0.1');
    };
    tryPort(preferred);
  });
}

/** 调系统命令打开浏览器 */
function openBrowser(url) {
  let cmd, args;
  if (platform() === 'darwin') {
    cmd = 'open';
    args = [url];
  } else if (platform() === 'win32') {
    cmd = 'cmd';
    args = ['/c', 'start', '""', url];
  } else {
    cmd = 'xdg-open';
    args = [url];
  }
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true, shell: platform() === 'win32' });
    child.unref();
  } catch (err) {
    // 打开失败不致命，让用户手动复制 URL
    console.warn(`  ⚠  自动打开浏览器失败：${err.message}`);
  }
}

const port = await findOpenPort(PREFERRED_PORT);
const url = `http://localhost:${port}/`;

const server = createServer(async (req, res) => {
  try {
    // 路径解析 + 防穿越（拒绝 ../ 跳出 dist）
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let filePath = normalize(join(ROOT, urlPath === '/' ? '/index.html' : urlPath));
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let stats;
    try { stats = await stat(filePath); } catch { /* fallthrough */ }

    // 目录 → 找 index.html
    if (stats && stats.isDirectory()) {
      filePath = join(filePath, 'index.html');
      try { stats = await stat(filePath); } catch { stats = null; }
    }

    // 找不到 → SPA fallback 回 index.html（这个项目所有路由都是 ?query，无 client-side hash routing）
    if (!stats || !stats.isFile()) {
      filePath = join(ROOT, 'index.html');
      try { stats = await stat(filePath); } catch { stats = null; }
    }

    if (!stats || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error: ' + err.message);
  }
});

server.listen(port, '127.0.0.1', () => {
  const banner = [
    '',
    '  ╔════════════════════════════════════════════════╗',
    '  ║   中台业务全景 — 预览已启动                     ║',
    '  ╚════════════════════════════════════════════════╝',
    `  📍 访问地址    ${url}`,
    '  ⏹  停止服务    关闭此窗口 / 按 Ctrl+C',
    '',
  ];
  console.log(banner.join('\n'));
  openBrowser(url);
});

const shutdown = (sig) => {
  console.log(`\n👋 已停止 (${sig || 'exit'})`);
  server.close(() => process.exit(0));
  // 兜底：如果 close 卡住，500ms 后强退
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
