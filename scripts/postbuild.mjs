#!/usr/bin/env node
/**
 * scripts/postbuild.mjs — vite build 收尾
 *
 * Vite 把 public/* 复制到 dist/* 后，给可执行脚本加 +x。
 * Windows 上 .bat 不需要 chmod，noop。
 *
 * 接在 `"build": "tsc -b && vite build && node scripts/postbuild.mjs"` 末尾。
 */

import { chmod } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platform } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

if (platform() === 'win32') {
  console.log('✓ postbuild: Windows 跳过 chmod（.bat 不需要可执行位）');
  process.exit(0);
}

const targets = ['dist/mac系统启动.command', 'dist/serve.mjs'];
for (const rel of targets) {
  const abs = resolve(ROOT, rel);
  try {
    await chmod(abs, 0o755);
    console.log(`✓ postbuild: chmod +x ${rel}`);
  } catch (err) {
    console.warn(`⚠ postbuild: ${rel} chmod 失败 — ${err.message}`);
  }
}
