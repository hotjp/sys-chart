// 量 L2 区块的实际尺寸 + 侧栏可用宽度
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots/diag-l2');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const cases = ['crawler-platform', 'tag-sense', 'api-gateway'];
for (const svc of cases) {
  await page.goto(`http://localhost:5173/?service=${svc}&level=2`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const skip = await page.$('button:has-text("跳过")');
  if (skip) { await skip.click(); await page.waitForTimeout(200); }
  await page.waitForSelector('aside');

  const m = await page.evaluate(() => {
    const aside = document.querySelector('aside[role=\"complementary\"]');
    const sec = document.querySelector('[aria-label="L2 关系"]');
    const view = document.querySelector('[data-testid="l2-relations"]');
    const row = view ? view.querySelector('.flex.items-center') : null;
    const cards = view ? view.querySelectorAll('[data-stage]') : [];
    return {
      drawerW: aside?.getBoundingClientRect().width,
      sectionW: sec?.getBoundingClientRect().width,
      sectionH: sec?.getBoundingClientRect().height,
      rowW: row?.scrollWidth,
      rowVisibleW: row?.getBoundingClientRect().width,
      rowH: row?.getBoundingClientRect().height,
      cardCount: cards.length,
      cardSample: cards[0] ? {
        w: cards[0].getBoundingClientRect().width,
        h: cards[0].getBoundingClientRect().height,
      } : null,
      wraps: row ? getComputedStyle(row).flexWrap : null,
    };
  });
  console.log(svc, JSON.stringify(m, null, 2));
  await page.screenshot({
    path: resolve(OUT_DIR, `${svc}-full.png`),
    fullPage: true,
    clip: undefined,
  });
}
await browser.close();
