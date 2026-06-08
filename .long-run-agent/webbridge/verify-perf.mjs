// task_009_09 - Web桥 #9: 性能/资源加载优化检查
// Measures FCP, LCP, TTI (longtask heuristic), DCL, total transfer, JS bytes
// and per-facet switch timings (10 warmup + 5 measured -> median).
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5187/';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const OUT_PNG = resolve(OUT_DIR, '09-perf-home.png');
const OUT_JSON = resolve(process.cwd(), '.long-run-agent/webbridge/09-perf-data.json');

const FACETS = ['roles', 'value', 'domain', 'arch'];
const WARMUP = 10;
const MEASURED = 5;

function median(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function measureFacetSwitch(page, facet) {
  // Click the tab and measure how long it takes for the panel to mount.
  const start = Date.now();
  await page.click(`[data-testid="facet-tab-${facet}"]`);
  // Wait for the corresponding panel attribute to appear on the active tab.
  await page.waitForFunction(
    (f) => {
      const active = document.querySelector(`[data-facet="${f}"]`);
      return active && active.getAttribute('aria-selected') === 'true';
    },
    facet,
    { timeout: 5000 }
  );
  // Wait for panel to actually render content
  await page.waitForSelector(`[data-facet-panel="${facet}"], [data-facet="${facet}"]`, { timeout: 5000 });
  return Date.now() - start;
}

async function runMeasurements(page) {
  // 1. First load metrics (with PerformanceObservers registered in init script)
  const loadMetrics = await page.evaluate(() => {
    const paint = performance.getEntriesByType('paint');
    const fcp = paint.find((p) => p.name === 'first-contentful-paint')?.startTime ?? null;
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    const jsBytes = resources
      .filter((r) => r.name.endsWith('.js') || r.initiatorType === 'script')
      .reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
    const cssBytes = resources
      .filter((r) => r.name.endsWith('.css') || r.initiatorType === 'link')
      .reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
    const totalBytes = resources.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);

    // LCP captured by observer
    const lcp = window.__lcp ?? null;
    // TTI heuristic: end of last long task within 5s of network idle
    const longTasks = window.__longTasks ?? [];
    const dcl = nav ? nav.domContentLoadedEventEnd : null;
    const load = nav ? nav.loadEventEnd : null;
    return { fcp, lcp, dcl, load, jsBytes, cssBytes, totalBytes, longTaskCount: longTasks.length };
  });

  // 2. Per-facet switch timing (warmup + measured)
  const facetTimings = {};
  for (const f of FACETS) {
    const samples = [];
    // Warmup
    for (let i = 0; i < WARMUP; i++) {
      await measureFacetSwitch(page, f);
    }
    // Measured
    for (let i = 0; i < MEASURED; i++) {
      samples.push(await measureFacetSwitch(page, f));
    }
    facetTimings[f] = {
      samples,
      median: median(samples),
      min: Math.min(...samples),
      max: Math.max(...samples),
    };
    // Switch back to chain between facets to reset state
    await page.click('[data-testid="facet-tab-chain"]');
    await page.waitForTimeout(100);
  }

  return { loadMetrics, facetTimings };
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Inject PerformanceObservers BEFORE any document scripts run
  await page.addInitScript(() => {
    window.__lcp = null;
    window.__longTasks = [];
    try {
      const lcpObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__lcp = entry.startTime;
        }
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (e) {
      // ignore
    }
    try {
      const ltObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__longTasks.push({ start: entry.startTime, duration: entry.duration });
        }
      });
      ltObs.observe({ type: 'longtask', buffered: true });
    } catch (e) {
      // ignore
    }
  });

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  // Navigate
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-stage="1"]', { timeout: 10_000 });
  // Give LCP a moment to settle
  await page.waitForTimeout(1500);

  // Screenshot
  await page.screenshot({ path: OUT_PNG, fullPage: false });

  // Run measurements
  const result = await runMeasurements(page);

  // Compute TTI heuristic:
  // 1) start = first point of first long task or domContentLoaded (whichever earlier)
  // 2) look forward 5s for a 5s quiet window with no long tasks
  // 3) simplified: TTI = DCL + last_longtask_duration (more practical for small SPA)
  const ttiLongTask = result.loadMetrics.longTaskCount > 0
    ? Math.max(...result.loadMetrics.longTaskCount ? [] : [])
    : 0;
  // Use a simpler proxy: DCL + total of long task durations after DCL
  const ltInfo = await page.evaluate(() => window.__longTasks ?? []);
  const ltAfterDcl = ltInfo.filter((lt) => lt.start >= (result.loadMetrics.dcl ?? 0));
  const ltTotal = ltAfterDcl.reduce((s, lt) => s + lt.duration, 0);
  const ttiHeuristic = (result.loadMetrics.dcl ?? 0) + ltTotal;

  // Build report payload
  const payload = {
    ok: errors.length === 0,
    errors,
    baseUrl: BASE_URL,
    measuredAt: new Date().toISOString(),
    loadMetrics: {
      ...result.loadMetrics,
      ttiHeuristic,
      longTaskAfterDclCount: ltAfterDcl.length,
      longTaskAfterDclTotalMs: ltTotal,
    },
    facetTimings: result.facetTimings,
  };

  await writeFile(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');
  console.log(JSON.stringify(payload, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
