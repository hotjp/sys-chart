// task_009_07 - Web桥 #7: 端到端 CEO 关键路径完整可用性测试
//
// 跑通整条 CEO 路径：
//   进 chain → 看 7 段 → 点 tag-sense → 展开 L3 → 切 arch 看 tag-sense 高亮
//   → 切回 chain 关 Drawer；同时验证 URL 状态保留（?facet=&service=&level=）
//
// 设计对照：DESIGN.md §3.1 / §9.1 / §9.2

import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5186/';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const VIEWPORT = { width: 1440, height: 900 };

// 关掉 onboarding 引导卡，避免遮挡 7 段图
async function dismissOnboarding(page) {
  const skip = await page.$('button:has-text("跳过")');
  if (skip) {
    await skip.click();
    await page.waitForTimeout(400);
  }
}

// 读取 URL search 串
async function readUrlSearch(page) {
  return await page.evaluate(() => window.location.search);
}

async function shot(page, name) {
  const path = resolve(OUT_DIR, name);
  await page.screenshot({ path, fullPage: false });
  return path;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  // 关闭首次访问的 onboarding（如果还在）
  await page.addInitScript(() => {
    try {
      localStorage.setItem('sys_chart_onboarding_dismissed', '1');
      localStorage.setItem('sys_chart_onboarding_state', JSON.stringify({ step: 4, dismissed: true }));
    } catch (e) { /* ignore */ }
  });

  const trace = [];
  const snap = (label, extra = {}) => {
    trace.push({ label, time: new Date().toISOString(), url: page.url(), search: new URL(page.url()).search, ...extra });
  };

  // ── Step 1: 首屏访问，默认 chain 切面 ──
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-stage="1"]', { timeout: 10_000 });
  await page.waitForTimeout(300);
  await dismissOnboarding(page);
  await page.waitForTimeout(300);
  await shot(page, '07a-home.png');
  const step1Search = await readUrlSearch(page);
  const step1StageCount = await page.evaluate(() => document.querySelectorAll('[data-stage]').length);
  const step1FacetActive = await page.evaluate(() => {
    const el = document.querySelector('[data-facet="chain"][aria-selected="true"]');
    return el ? 'chain' : null;
  });
  snap('step1: home loaded (chain default)', { stageCount: step1StageCount, facetActive: step1FacetActive, search: step1Search });

  // ── Step 2: chain 切面 7 段完全渲染 ──
  await page.waitForTimeout(300);
  await shot(page, '07b-7-stages.png');
  const step2Stages = await page.evaluate(() => {
    const out = [];
    for (let i = 1; i <= 7; i++) {
      const el = document.querySelector(`[data-stage="${i}"]`);
      if (!el) { out.push({ stage: i, present: false }); continue; }
      const r = el.getBoundingClientRect();
      out.push({ stage: i, present: true, top: Math.round(r.top), height: Math.round(r.height), inViewport: r.top < window.innerHeight && r.bottom > 0 });
    }
    return out;
  });
  snap('step2: 7 stages rendered', { stages: step2Stages });

  // ── Step 3: 点击 tag-sense 服务卡 ──
  // tag-sense 卡 = [data-service-id="tag-sense"] (在 chain 切面是 ServiceCard)
  await page.click('[data-service-id="tag-sense"]');
  await page.waitForSelector('aside[data-service-id="tag-sense"]', { timeout: 5_000 });
  await page.waitForTimeout(300);
  await shot(page, '07c-click-tag-sense.png');
  const step3Search = await readUrlSearch(page);
  const step3Drawer = await page.evaluate(() => {
    const aside = document.querySelector('aside[data-service-id="tag-sense"]');
    if (!aside) return { present: false };
    const l1 = aside.querySelector('[data-level="1"]');
    return { present: true, l1Visible: !!l1 };
  });
  snap('step3: clicked tag-sense (chain)', { drawer: step3Drawer, search: step3Search });

  // ── Step 4: Drawer 打开后展示 L1 ──
  await page.waitForTimeout(300);
  await shot(page, '07d-drawer-l1.png');
  const step4Search = await readUrlSearch(page);
  snap('step4: drawer L1 visible', { search: step4Search });

  // ── Step 5: 展开 L3 技术视图 ──
  // Drawer 底部的 DrillEntryButton：可见文本是 "看技术细节" / aria-label 同此
  // 但 Drawer 内 title 按钮在 chain 切面 = "收起 L3 技术"（已展开态）或 "看技术细节"（未展开）
  // 用更稳的 selector：L3 入口 = section[aria-label="下钻入口"] 下的第 2 个按钮
  const l3Btn = await page.$('section[aria-label="下钻入口"] button:nth-of-type(2)');
  if (!l3Btn) throw new Error('L3 entry button (2nd button in 下钻入口 section) not found');
  // 验证其可见文本
  const l3BtnText = (await l3Btn.textContent())?.trim();
  if (!l3BtnText || (!l3BtnText.includes('技术') && !l3BtnText.includes('L3'))) {
    throw new Error(`L3 button text unexpected: "${l3BtnText}"`);
  }
  await l3Btn.click();
  await page.waitForSelector('aside[data-service-id="tag-sense"] [data-level="3"]', { timeout: 5_000 });
  await page.waitForTimeout(300);
  await shot(page, '07e-drawer-l3.png');
  const step5Search = await readUrlSearch(page);
  const step5L3 = await page.evaluate(() => {
    const aside = document.querySelector('aside[data-service-id="tag-sense"]');
    const l2 = aside?.querySelector('[data-level="2"]');
    const l3 = aside?.querySelector('[data-level="3"]');
    return { l2Visible: !!l2, l3Visible: !!l3 };
  });
  snap('step5: L3 expanded', { levels: step5L3, search: step5Search });

  // ── Step 6: 切换到 arch 切面，验证 tag-sense 跨切面高亮 ──
  await page.click('[data-facet="arch"]');
  await page.waitForSelector('[data-facet-panel="arch"], [data-facet="arch"][aria-selected="true"]', { timeout: 5_000 });
  await page.waitForTimeout(500);
  await shot(page, '07f-switch-arch.png');
  const step6Search = await readUrlSearch(page);
  const step6Highlight = await page.evaluate(() => {
    // 跨切面高亮：arch 视图下 tag-sense 节点带 data-highlighted="true"
    const all = Array.from(document.querySelectorAll('[data-highlighted="true"]'));
    const archNodes = all.filter((el) => el.hasAttribute('data-arch-service'));
    const tagSense = archNodes.find((el) => el.getAttribute('data-arch-service') === 'tag-sense');
    return {
      totalHighlighted: all.length,
      archHighlightedCount: archNodes.length,
      tagSenseHighlighted: !!tagSense,
      tagSenseClasses: tagSense ? tagSense.className : null,
    };
  });
  const step6FacetActive = await page.evaluate(() => {
    const el = document.querySelector('[data-facet="arch"][aria-selected="true"]');
    return el ? 'arch' : null;
  });
  snap('step6: switched to arch, tag-sense highlighted', {
    highlight: step6Highlight,
    facetActive: step6FacetActive,
    search: step6Search,
  });

  // ── Step 7: 切回 chain 切面，Drawer 仍保留打开 ──
  await page.click('[data-facet="chain"]');
  await page.waitForSelector('[data-facet="chain"][aria-selected="true"]', { timeout: 5_000 });
  await page.waitForTimeout(500);
  await shot(page, '07g-switch-back-chain.png');
  const step7Search = await readUrlSearch(page);
  const step7Drawer = await page.evaluate(() => {
    const aside = document.querySelector('aside[data-service-id="tag-sense"]');
    if (!aside) return { present: false };
    const l3 = aside.querySelector('[data-level="3"]');
    return { present: true, l3StillVisible: !!l3 };
  });
  const step7ChainHighlight = await page.evaluate(() => {
    // chain 视图下：tag-sense ServiceCard 仍带 data-highlighted
    const card = document.querySelector('[data-service-id="tag-sense"][data-highlighted="true"]');
    return { tagSenseCardHighlighted: !!card };
  });
  snap('step7: switched back to chain, drawer still open', {
    drawer: step7Drawer,
    chainHighlight: step7ChainHighlight,
    search: step7Search,
  });

  // ── Step 8: 关闭 Drawer ──
  // 关闭按钮：aria-label="关闭 Drawer"，但 arch 切面右上角也可能有 close 图标；
  // 优先用 aside 内的 close 按钮
  const closeBtn = await page.$('aside[data-service-id="tag-sense"] button[aria-label="关闭 Drawer"]');
  if (!closeBtn) throw new Error('Close drawer button (aria-label="关闭 Drawer") not found');
  await closeBtn.click();
  await page.waitForTimeout(500);
  await shot(page, '07h-close-drawer.png');
  const step8Search = await readUrlSearch(page);
  const step8Drawer = await page.evaluate(() => {
    const aside = document.querySelector('aside[data-service-id="tag-sense"]');
    return { present: !!aside };
  });
  snap('step8: drawer closed', { drawer: step8Drawer, search: step8Search });

  // ── Step 9: 暗色模式快速重测（验证 487f7e5 修复后是否生效） ──
  // 切换到 dark 模式
  await page.click('[data-testid="theme-toggle"]');
  await page.waitForTimeout(400);
  // 切回 chain 切面，截图一张 dark + chain
  await page.click('[data-facet="chain"]');
  await page.waitForTimeout(500);
  await shot(page, '07i-dark-chain.png');
  const step9Dark = await page.evaluate(() => {
    const html = document.documentElement;
    const body = document.body;
    const bodyBg = getComputedStyle(body).backgroundColor;
    const htmlClasses = html.className;
    return {
      htmlHasDark: htmlClasses.includes('dark'),
      bodyBg,
    };
  });
  // 简单像素亮度采样：用 canvas 读取顶 30% 区域
  const step9Brightness = await page.evaluate(async () => {
    // 我们拿不到完整 png 的像素，但 body bg 颜色能反映主体背景
    return getComputedStyle(document.body).backgroundColor;
  });
  snap('step9: dark mode re-check', { dark: step9Dark, bodyBg: step9Brightness });

  // 切回 light 模式收尾
  await page.click('[data-testid="theme-toggle"]');
  await page.waitForTimeout(400);

  const summary = {
    ok: errors.length === 0,
    errors,
    trace,
    finalUrl: page.url(),
  };
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
