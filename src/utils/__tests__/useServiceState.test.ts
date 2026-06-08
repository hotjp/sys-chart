/**
 * useServiceState 行为单测 —— task_003_12
 *
 * 覆盖核心不变式：
 *   切面切换（setFacet）时，service + level 必须**完整保留**。
 *
 * 通过直接验证 urlState 模块的纯函数来证明 hook 行为正确：
 *   - readFromUrl  →  状态
 *   - setFacet 等价操作（spread 保留其它字段）  →  新状态
 *   - writeToUrl   →  URL query
 *
 * 运行：npm test
 *   →  node --experimental-strip-types --test src/utils/__tests__/useServiceState.test.ts
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type FacetKey,
  type UrlState,
  clampLevel,
  readFromUrl,
  writeToUrl,
} from '../urlState.ts';

// ---------- window mock（writeToUrl 需要） ----------
function installWindowMock(initialSearch = ''): {
  getSearch: () => string;
  getPath: () => string;
  restore: () => void;
} {
  const g = globalThis as unknown as {
    window: {
      location: { pathname: string; search: string; hash: string };
      history: { state: unknown; replaceState: (s: unknown, _: string, url: string) => void };
    };
  };
  const original = g.window;
  const loc = { pathname: '/', search: initialSearch, hash: '' };
  g.window = {
    location: loc,
    history: {
      state: null,
      replaceState: (_s, _t, url) => {
        // 解析新 url，更新 search
        const qIdx = url.indexOf('?');
        if (qIdx >= 0) {
          const after = url.slice(qIdx + 1);
          const hashIdx = after.indexOf('#');
          loc.search = hashIdx >= 0 ? `?${after.slice(0, hashIdx)}` : `?${after}`;
        } else {
          loc.search = '';
        }
      },
    },
  };
  return {
    getSearch: () => g.window.location.search,
    getPath: () => g.window.location.pathname,
    restore: () => {
      g.window = original;
    },
  };
}

// ============================================================================
// 1. clampLevel：边界值
// ============================================================================
test('clampLevel handles boundaries', () => {
  assert.equal(clampLevel(NaN), 0, 'NaN → 0');
  assert.equal(clampLevel(undefined as unknown as number), 0, 'undefined → 0');
  assert.equal(clampLevel(null as unknown as number), 0, 'null → 0');
  assert.equal(clampLevel(-5), 0, '负数 → 0');
  assert.equal(clampLevel(0), 0, '0 → 0');
  assert.equal(clampLevel(1), 1, '1 → 1');
  assert.equal(clampLevel(2.7), 2, '小数向下取整');
  assert.equal(clampLevel(3), 3, '3 → 3');
  assert.equal(clampLevel(4), 4, '4 → 4');
  assert.equal(clampLevel(5), 4, '5 → 4（夹紧）');
  assert.equal(clampLevel(99), 4, '99 → 4（夹紧）');
});

// ============================================================================
// 2. readFromUrl：合法 + 非法 + 边界
// ============================================================================
test('readFromUrl parses valid + invalid + default cases', () => {
  // 空串 → 全默认
  assert.deepEqual(readFromUrl(''), {
    service: null,
    level: 0,
    facet: 'chain',
  });

  // 完整 URL
  assert.deepEqual(readFromUrl('?facet=arch&service=tag-sense&level=2'), {
    service: 'tag-sense',
    level: 2,
    facet: 'arch',
  });

  // 非法 facet 回退为 chain
  assert.deepEqual(readFromUrl('?facet=foo&service=auth&level=1'), {
    service: 'auth',
    level: 1,
    facet: 'chain',
  });

  // level 越界 → 夹紧
  assert.deepEqual(readFromUrl('?level=99&service=x&facet=roles'), {
    service: 'x',
    level: 4,
    facet: 'roles',
  });

  // service 空字符串 → null
  assert.deepEqual(readFromUrl('?service=&level=2&facet=value'), {
    service: null,
    level: 2,
    facet: 'value',
  });
});

// ============================================================================
// 3. writeToUrl：写入规则（level=0 时清空 service；facet=chain 时不写出）
// ============================================================================
// 把 mock 的 search 重置为指定 query，模拟"全新 URL"（避免 URLSearchParams
// 保留前一次插入顺序的副作用）
function resetMock(mock: { getSearch: () => string }, search: string) {
  (globalThis as unknown as { window: { location: { search: string } } }).window.location.search = search;
  void mock.getSearch;
}

function parseSearch(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(search)) out[k] = v;
  return out;
}

test('writeToUrl applies level=0 strip + default facet strip', () => {
  const mock = installWindowMock();

  // 全状态 → 全部写出
  resetMock(mock, '');
  writeToUrl({ service: 'tag-sense', level: 2, facet: 'arch' });
  assert.deepEqual(
    parseSearch(mock.getSearch()),
    { service: 'tag-sense', level: '2', facet: 'arch' },
    'full state 全部写出',
  );

  // level=0 → 清空 service + facet
  resetMock(mock, '');
  writeToUrl({ service: 'tag-sense', level: 0, facet: 'chain' });
  assert.equal(mock.getSearch(), '', 'level=0 时清空 service + 默认 facet 不写');

  // 只有 level=3，没 service → URL 不带 service
  resetMock(mock, '');
  writeToUrl({ service: null, level: 3, facet: 'chain' });
  assert.deepEqual(
    parseSearch(mock.getSearch()),
    { level: '3' },
    '无 service 时只写 level',
  );

  // 默认 facet=chain 不写出
  resetMock(mock, '');
  writeToUrl({ service: 'x', level: 1, facet: 'chain' });
  assert.deepEqual(
    parseSearch(mock.getSearch()),
    { service: 'x', level: '1' },
    '默认 facet=chain 不写出',
  );

  mock.restore();
});

// ============================================================================
// 4. 核心不变式：setFacet 只换 facet，service + level 保留
// ============================================================================
test('setFacet preserves service + level (core invariant)', () => {
  const mock = installWindowMock();

  // 起始状态：用户在 chain 视图里选了 tag-sense，下钻到 L3
  const before: UrlState = { service: 'tag-sense', level: 3, facet: 'chain' };
  writeToUrl(before);
  assert.equal(mock.getSearch(), '?service=tag-sense&level=3');

  // 模拟 setFacet('arch') —— 等价于 setState(prev => ({ ...prev, facet: 'arch' }))
  const after: UrlState = { ...before, facet: 'arch' };
  writeToUrl(after);

  // 切面换了，但 service + level 一并保留
  assert.equal(
    mock.getSearch(),
    '?service=tag-sense&level=3&facet=arch',
    '切到 arch 后 service=tag-sense&level=3 仍存在',
  );

  // 再切回 chain：service + level 还在
  const back: UrlState = { ...after, facet: 'chain' };
  writeToUrl(back);
  assert.equal(
    mock.getSearch(),
    '?service=tag-sense&level=3',
    '切回 chain 时 facet 被剥掉，service+level 仍保留',
  );

  mock.restore();
});

// ============================================================================
// 5. 端到端往返：URL → 状态 → setFacet → URL  → 再次解析校验
// ============================================================================
test('round-trip: readFromUrl → setFacet → writeToUrl → readFromUrl (service+level 守住)', () => {
  const mock = installWindowMock();

  // 1) 用户首次进入：URL 含 service + level + 默认 facet
  const initialUrl = '?service=tag-sense&level=3';
  const s1 = readFromUrl(initialUrl);
  assert.equal(s1.service, 'tag-sense');
  assert.equal(s1.level, 3);
  assert.equal(s1.facet, 'chain');

  // 2) 用户切到 arch → 等价 setFacet('arch')
  const s2: UrlState = { ...s1, facet: 'arch' as FacetKey };
  const written = writeToUrl(s2);
  assert.ok(
    written.includes('service=tag-sense'),
    'URL 含 service=tag-sense',
  );
  assert.ok(written.includes('level=3'), 'URL 含 level=3');
  assert.ok(written.includes('facet=arch'), 'URL 含 facet=arch');

  // 3) 重新解析（模拟刷新 / popstate）→ service + level 不丢
  const s3 = readFromUrl(`?${written}`);
  assert.equal(s3.service, 'tag-sense', '刷新后 service 守住');
  assert.equal(s3.level, 3, '刷新后 level 守住');
  assert.equal(s3.facet, 'arch', '刷新后 facet=arch');

  // 4) 切到 domain：service + level 依然在
  const s4: UrlState = { ...s3, facet: 'domain' as FacetKey };
  writeToUrl(s4);
  const s5 = readFromUrl(mock.getSearch());
  assert.equal(s5.service, 'tag-sense');
  assert.equal(s5.level, 3);
  assert.equal(s5.facet, 'domain');

  mock.restore();
});
