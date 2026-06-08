/**
 * mdParser 行为单测 —— task_008_01
 *
 * 覆盖核心不变式（5 case）：
 *   1. parseFile 单文件：name / fileId / positioning 必填且 fileId 来自文件名
 *   2. parseAll 批量：返回 8~9 个服务（architecture.md 可选）
 *   3. 每篇 positioning 字段都非空（解析器硬性约束）
 *   4. 至少 1 篇含 capabilities 或 techStack（结构化抽取至少有一维成功）
 *   5. 解析不存在的文件应抛带「文件不存在」的 Error
 *
 * 运行：npm test
 *   →  node --experimental-strip-types --no-warnings --test src/parser/__tests__/mdParser.test.ts
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { parseAll, parseFile } from '../mdParser.ts';

// npm test 从项目根目录启动 cwd = 项目根
const RAW_DOCS_DIR = path.resolve('src/raw-docs');
const TAG_SENSE = path.join(RAW_DOCS_DIR, 'tag-sense.md');

// ============================================================================
// 1. parseFile('tag-sense.md')：name / fileId / positioning 推断
// ============================================================================
test('parseFile: tag-sense.md → fileId=tag-sense, name 含「标签」, positioning 非空', () => {
  const svc = parseFile(TAG_SENSE);

  // fileId 来自 basename（无后缀）
  assert.equal(svc.fileId, 'tag-sense', 'fileId 应等于 basename 去后缀');

  // H1 = `[Demo] Tag Sense - 标签系统后端设计文档`，
  // cleanName 去掉 [Demo] 前缀与首尾装饰后保留中文部分
  assert.ok(svc.name.length > 0, 'name 不应为空');
  assert.ok(
    svc.name.includes('标签') || svc.name.includes('Tag Sense'),
    `name 应包含「标签」或「Tag Sense」，实际：${svc.name}`,
  );

  // positioning 是硬性必填字段
  assert.ok(
    typeof svc.positioning === 'string' && svc.positioning.length > 0,
    'positioning 应为非空字符串',
  );

  // 默认其它字段都是数组（即使空也应是数组，不是 undefined）
  assert.ok(Array.isArray(svc.capabilities), 'capabilities 应为数组');
  assert.ok(Array.isArray(svc.techStack), 'techStack 应为数组');
  assert.ok(Array.isArray(svc.dependsOn), 'dependsOn 应为数组');
  assert.ok(Array.isArray(svc.keyFlows), 'keyFlows 应为数组');

  // sourcePath 与输入一致（绝对路径或相对路径，endsWith 即可）
  assert.ok(
    svc.sourcePath.endsWith('tag-sense.md'),
    `sourcePath 应以 tag-sense.md 结尾，实际：${svc.sourcePath}`,
  );
});

// ============================================================================
// 2. parseAll('src/raw-docs/')：返回 8~9 个服务
// ============================================================================
test('parseAll: src/raw-docs/ → 返回 8~9 个服务（含 architecture.md 共 9 篇）', () => {
  const services = parseAll(RAW_DOCS_DIR);

  // 9 篇 raw-docs 全部能解析 → 9；个别失败 → 至少 8
  assert.ok(
    services.length >= 8 && services.length <= 9,
    `服务数应在 8~9 之间，实际：${services.length}`,
  );

  // 按文件名字典序排列，architecture 在前
  assert.equal(
    services[0].fileId,
    'GATEWAY_BEST_PRACTICES',
    '字典序首项应为 GATEWAY_BEST_PRACTICES',
  );

  // tag-sense 必在其中
  const ids = services.map((s) => s.fileId);
  assert.ok(ids.includes('tag-sense'), '结果应含 tag-sense');
  assert.ok(ids.includes('auth-center'), '结果应含 auth-center');
  assert.ok(ids.includes('data-service'), '结果应含 data-service');
});

// ============================================================================
// 3. 每篇 positioning 字段都非空
// ============================================================================
test('parseAll: 每篇 positioning 字段均非空（解析器硬性保证）', () => {
  const services = parseAll(RAW_DOCS_DIR);

  assert.ok(services.length > 0, '应至少解析出 1 篇');

  for (const svc of services) {
    assert.ok(
      typeof svc.positioning === 'string',
      `${svc.fileId}: positioning 应为 string`,
    );
    assert.ok(
      svc.positioning.trim().length > 0,
      `${svc.fileId}: positioning 去除空白后应非空，实际：「${svc.positioning}」`,
    );
  }
});

// ============================================================================
// 4. 至少 1 篇含 capabilities 或 techStack（结构化抽取至少一维命中）
// ============================================================================
test('parseAll: 至少 1 篇含 capabilities 或 techStack（结构化抽取未全空）', () => {
  const services = parseAll(RAW_DOCS_DIR);

  const hasAny = services.some(
    (s) => s.capabilities.length > 0 || s.techStack.length > 0,
  );
  assert.ok(
    hasAny,
    '至少应有一篇 service 在 capabilities 或 techStack 维度上抽取到内容',
  );

  // 额外：分别统计两个维度的命中数，给后续优化提供信号
  const capCount = services.filter((s) => s.capabilities.length > 0).length;
  const techCount = services.filter((s) => s.techStack.length > 0).length;
  assert.ok(
    capCount + techCount > 0,
    `capabilities 命中 ${capCount} 篇，techStack 命中 ${techCount} 篇，合计应 > 0`,
  );
});

// ============================================================================
// 5. 解析不存在的文件应抛错
// ============================================================================
test('parseFile: 解析不存在的文件应抛带「文件不存在」的 Error', () => {
  const ghost = path.join(RAW_DOCS_DIR, '__definitely_not_exists__.md');

  assert.throws(
    () => parseFile(ghost),
    (err: unknown) => {
      assert.ok(err instanceof Error, '应抛出 Error 实例');
      assert.ok(
        /文件不存在/.test(err.message),
        `错误信息应包含「文件不存在」，实际：${err.message}`,
      );
      assert.ok(
        err.message.includes('__definitely_not_exists__.md'),
        `错误信息应包含文件名，实际：${err.message}`,
      );
      return true;
    },
  );
});
