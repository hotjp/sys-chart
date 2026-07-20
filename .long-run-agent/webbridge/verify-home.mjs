// task_009_01 - Web桥 #1: verify 7-stage data flow chain first-screen render
// Uses Playwright (project already has @playwright/test) because kimi-webbridge
// requires the user browser extension to be connected.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5180/';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const OUT_PNG = resolve(OUT_DIR, '01-home.png');

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-stage="1"]', { timeout: 10_000 });

  // Capture first-screen (1440x900 viewport) screenshot
  await page.screenshot({ path: OUT_PNG, fullPage: false });

  // Verification queries
  const result = await page.evaluate(() => {
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => Array.from(document.querySelectorAll(sel));

    const stages = $$('[data-stage]').map((el) => ({
      stage: el.getAttribute('data-stage'),
      visible: el.getBoundingClientRect().width > 0,
    }));

    // gold concept = 阶段 5/6 service card with gold border
    // Inspect computed style for cards inside stage 5 and 6
    const stage5 = $('[data-stage="5"]');
    const stage6 = $('[data-stage="6"]');
    const stage7 = $('[data-stage="7"]');
    const stage1 = $('[data-stage="1"]');

    const cardBorder = (root) => {
      if (!root) return null;
      const card = root.querySelector('.shadow-node');
      if (!card) return null;
      const cs = getComputedStyle(card);
      return { borderColor: cs.borderColor, borderWidth: cs.borderWidth, className: card.className };
    };

    // Look for in-chain-concept data attribute
    const conceptEls = $$('[data-in-chain-concept]').map((el) => ({
      tag: el.tagName,
      concept: el.getAttribute('data-in-chain-concept'),
      stage: el.closest('[data-stage]')?.getAttribute('data-stage'),
    }));

    // Gold concept connector
    const goldConnector = $('[data-gold-concept]');

    // Customer exit frame & arrow
    const customerFrame = $('[data-role="customer-exit-frame"]');
    const customerArrow = $('[data-role="customer-exit-arrow"]');

    // WhyBanner
    const banner = $('section[aria-label="数据流转 7 段链路"] > div');
    const bannerText = banner ? banner.textContent.trim().slice(0, 80) : null;

    // Stage 1 grey = external source card
    const externalCard = stage1?.querySelector('.bg-slate-100');

    return {
      stages,
      stageCount: stages.length,
      stageValues: stages.map((s) => s.stage),
      cardStage5: cardBorder(stage5),
      cardStage6: cardBorder(stage6),
      cardStage7: cardBorder(stage7),
      cardStage1: cardBorder(stage1),
      conceptEls,
      hasGoldConnector: !!goldConnector,
      hasCustomerFrame: !!customerFrame,
      hasCustomerArrow: !!customerArrow,
      hasBanner: !!banner,
      bannerText,
      hasExternalCard: !!externalCard,
      externalClass: externalCard ? externalCard.className : null,
      url: location.href,
    };
  });

  console.log(JSON.stringify({ ok: errors.length === 0, errors, result }, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
