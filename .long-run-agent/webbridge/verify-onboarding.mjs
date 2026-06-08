// task_009_06 - Web桥 #6: verify CEO 4 步走首屏 onboarding 引导
// - 清 localStorage → 触发 onboarding 浮卡
// - 截 4 步（chain/roles/value/domain 切面切换）
// - 关闭后再访问 → 卡片不再出现（localStorage 持久化）
//
// 数据来源：
//   - src/components/OnboardingCard.tsx
//     * data-onboarding-card="true"  ← 浮卡根
//     * data-onboarding-start="true" ← "开始" 按钮（点击后 4 步串场）
//     * data-onboarding-skip="true"  ← "跳过" 按钮
//     * data-onboarding-close="true" ← 顶部 "×" 关闭
//     * data-onboarding-step=<facet> ← 4 步列表 li
//   - localStorage key: 'sys_chart_onboarded'，值 '1' 表示已关闭
//   - 4 步串场间隔 900ms，最后一步后 600ms 自动 dismiss
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5185/';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const ONBOARDED_KEY = 'sys_chart_onboarded';

const log = (...args) => console.log(...args);
const fmtAssert = (ok, msg) => (ok ? `  [PASS] ${msg}` : `  [FAIL] ${msg}`);

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });

  const findings = [];
  const checks = [];
  const stepShots = {};

  // ────────────────────────────────────────────────────────────
  // 第 1 步：清 localStorage → 首次访问 → 浮卡出现
  // ────────────────────────────────────────────────────────────
  log('=== Step A: 首次访问（清 localStorage）===');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  // 必须在同源下才能清
  await page.evaluate((key) => {
    try { window.localStorage.removeItem(key); } catch (_) { /* ignore */ }
  }, ONBOARDED_KEY);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-onboarding-card="true"]', { timeout: 10_000 });
  await page.waitForTimeout(300); // 让标题/列表文字稳定

  // 截图：06a-onboard-step1.png —— 浮卡初次出现时（默认 chain 切面）
  stepShots.step1 = resolve(OUT_DIR, '06a-onboard-step1.png');
  await page.screenshot({ path: stepShots.step1, fullPage: false });

  const initialState = await page.evaluate((KEY) => {
    const card = document.querySelector('[data-onboarding-card="true"]');
    const rect = card ? card.getBoundingClientRect() : null;
    const steps = Array.from(
      document.querySelectorAll('[data-onboarding-step]')
    ).map((el) => ({
      facet: el.getAttribute('data-onboarding-step'),
      text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
    }));
    const startBtn = document.querySelector('[data-onboarding-start="true"]');
    const skipBtn = document.querySelector('[data-onboarding-skip="true"]');
    const closeBtn = document.querySelector('[data-onboarding-close="true"]');
    const activeFacet = document.querySelector('[data-facet][aria-selected="true"]');
    return {
      onboardedFlag: localStorage.getItem(KEY),
      cardVisible: !!card,
      cardRect: rect ? {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
      } : null,
      steps,
      hasStartBtn: !!startBtn,
      hasSkipBtn: !!skipBtn,
      hasCloseBtn: !!closeBtn,
      startLabel: startBtn ? startBtn.textContent.trim() : null,
      skipLabel: skipBtn ? skipBtn.textContent.trim() : null,
      activeFacet: activeFacet ? activeFacet.getAttribute('data-facet') : null,
      url: location.href,
    };
  }, ONBOARDED_KEY);

  log('initialState:', JSON.stringify(initialState, null, 2));
  checks.push(fmtAssert(initialState.cardVisible, '06a: 浮卡 [data-onboarding-card] 出现'));
  checks.push(fmtAssert(initialState.steps.length === 4, `06a: 4 步列表渲染（实际 ${initialState.steps.length} 项）`));
  checks.push(fmtAssert(
    initialState.steps.map((s) => s.facet).join(',') === 'chain,roles,value,domain',
    '06a: 4 步顺序 = chain,roles,value,domain（与 DESIGN.md 附录 C 一致）'
  ));
  checks.push(fmtAssert(initialState.hasStartBtn && initialState.hasSkipBtn && initialState.hasCloseBtn,
    '06a: "开始 / 跳过 / ×" 三个操作按钮齐备'));
  checks.push(fmtAssert(initialState.activeFacet === 'chain', '06a: 当前切面 = chain（默认）'));

  // ────────────────────────────────────────────────────────────
  // 第 2~4 步：点击"开始" → 自动串场 4 个切面
  // 06a 已经是 chain（默认）；此处截 06b=roles / 06c=value / 06d=domain
  //   handleStart 内部 4 个 setTimeout 触发点（点击后）：
  //     900ms  → setFacet(chain)   ← 默认已是 chain，等价 noop
  //     1800ms → setFacet(roles)
  //     2700ms → setFacet(value)
  //     3600ms → setFacet(domain)  ← 最后一步
  //     4200ms → dismiss()         ← 自动关闭
  // ────────────────────────────────────────────────────────────
  log('\n=== Step B: 点击"开始" → 串场到 roles (06b) ===');
  const t0 = Date.now();
  await page.click('[data-onboarding-start="true"]');
  // 跳到 1800ms + 200ms 渲染稳定
  await page.waitForTimeout(2000);

  stepShots.step2 = resolve(OUT_DIR, '06b-onboard-step2.png');
  await page.screenshot({ path: stepShots.step2, fullPage: false });

  const stateRoles = await page.evaluate(() => {
    const active = document.querySelector('[data-facet][aria-selected="true"]');
    return { activeFacet: active ? active.getAttribute('data-facet') : null };
  });
  log(`06b @ t=${Date.now() - t0}ms:`, JSON.stringify(stateRoles));
  checks.push(fmtAssert(stateRoles.activeFacet === 'roles',
    '06b: 切面切到 roles（步骤 2 "看多角色场景"）'));

  log('\n=== Step C: 串场到 value (06c) ===');
  await page.waitForTimeout(900); // value @ 2700ms
  stepShots.step3 = resolve(OUT_DIR, '06c-onboard-step3.png');
  await page.screenshot({ path: stepShots.step3, fullPage: false });

  const stateValue = await page.evaluate(() => {
    const active = document.querySelector('[data-facet][aria-selected="true"]');
    const card = document.querySelector('[data-onboarding-card="true"]');
    return {
      activeFacet: active ? active.getAttribute('data-facet') : null,
      cardStillVisible: !!card,
    };
  });
  log(`06c @ t=${Date.now() - t0}ms:`, JSON.stringify(stateValue));
  checks.push(fmtAssert(stateValue.activeFacet === 'value',
    '06c: 切面切到 value（步骤 3 "看未来提效"）'));

  log('\n=== Step D: 串场到 domain (06d) ===');
  await page.waitForTimeout(900); // domain @ 3600ms
  stepShots.step4 = resolve(OUT_DIR, '06d-onboard-step4.png');
  await page.screenshot({ path: stepShots.step4, fullPage: false });

  const stateDomain = await page.evaluate(() => {
    const active = document.querySelector('[data-facet][aria-selected="true"]');
    const card = document.querySelector('[data-onboarding-card="true"]');
    return {
      activeFacet: active ? active.getAttribute('data-facet') : null,
      cardStillVisible: !!card,
    };
  });
  log(`06d @ t=${Date.now() - t0}ms:`, JSON.stringify(stateDomain));
  checks.push(fmtAssert(stateDomain.activeFacet === 'domain',
    '06d: 切面切到 domain（步骤 4 "看业务域"，最后一步）'));

  // 最后一步完成后 600ms 自动 dismiss；再等到卡片消失
  log('\n=== Step E: 等待最后一步后自动关闭 ===');
  await page.waitForFunction(
    () => !document.querySelector('[data-onboarding-card="true"]'),
    { timeout: 5000 }
  ).catch(() => null);
  await page.waitForTimeout(200);

  stepShots.afterClose = resolve(OUT_DIR, '06e-after-close.png');
  await page.screenshot({ path: stepShots.afterClose, fullPage: false });

  const stateAfterClose = await page.evaluate((KEY) => ({
    cardVisible: !!document.querySelector('[data-onboarding-card="true"]'),
    onboardedFlag: localStorage.getItem(KEY),
    activeFacet: document.querySelector('[data-facet][aria-selected="true"]')?.getAttribute('data-facet') ?? null,
    url: location.href,
  }), ONBOARDED_KEY);
  log('after close:', JSON.stringify(stateAfterClose));
  checks.push(fmtAssert(!stateAfterClose.cardVisible, '06e: 自动关闭后浮卡消失'));
  checks.push(fmtAssert(stateAfterClose.onboardedFlag === '1',
    '06e: localStorage.sys_chart_onboarded = "1"（已写入持久化标记）'));

  // ────────────────────────────────────────────────────────────
  // 第 5 步：刷新页面 → 浮卡不再出现
  // ────────────────────────────────────────────────────────────
  log('\n=== Step F: 刷新页面 → 验证持久化 ===');
  await page.reload({ waitUntil: 'networkidle' });
  // 显式等一下 useEffect 把 onboarded 状态置 true 后再断言
  await page.waitForTimeout(500);

  stepShots.reload = resolve(OUT_DIR, '06f-reload-no-card.png');
  await page.screenshot({ path: stepShots.reload, fullPage: false });

  const stateReload = await page.evaluate((KEY) => ({
    cardVisible: !!document.querySelector('[data-onboarding-card="true"]'),
    onboardedFlag: localStorage.getItem(KEY),
    activeFacet: document.querySelector('[data-facet][aria-selected="true"]')?.getAttribute('data-facet') ?? null,
  }), ONBOARDED_KEY);
  log('after reload:', JSON.stringify(stateReload));
  checks.push(fmtAssert(!stateReload.cardVisible, '06f: 刷新后浮卡不再出现（持久化生效）'));
  checks.push(fmtAssert(stateReload.onboardedFlag === '1', '06f: 刷新后 localStorage 标记仍为 "1"'));

  // ────────────────────────────────────────────────────────────
  // 总结
  // ────────────────────────────────────────────────────────────
  const summary = {
    baseUrl: BASE_URL,
    viewport: '1440x900',
    errors,
    checks,
    findings,
    initial: {
      cardRect: initialState.cardRect,
      steps: initialState.steps.map((s) => s.facet),
    },
    sequence: {
      '06a-step1 (initial)': 'chain',
      '06b-step2 (after 开始 + 1.8s)': 'roles',
      '06c-step3 (after 开始 + 2.7s)': 'value',
      '06d-step4 (after 开始 + 3.6s)': 'domain',
      '06e-after-auto-close (~4.2s)': stateAfterClose.activeFacet,
      '06f-reload': stateReload.activeFacet,
    },
    screenshots: Object.fromEntries(
      Object.entries(stepShots).map(([k, p]) => [k, p.replace(process.cwd() + '/', '')])
    ),
  };

  console.log('\n=== CHECKS ===');
  checks.forEach((c) => log(c));
  console.log('\n=== SUMMARY ===');
  log(JSON.stringify(summary, null, 2));

  await browser.close();

  if (errors.length > 0) {
    log('\n[ERRORS]', errors);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
