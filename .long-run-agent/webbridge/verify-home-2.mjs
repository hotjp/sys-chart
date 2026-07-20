// task_009_01 - dismiss CEO guide overlay and re-screenshot to confirm stage 7 customer block
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const OUT_PNG = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots/01-home-clean.png');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-stage="1"]');

// Try to dismiss the CEO guide if present
const guide = await page.$('text=CEO 4 步走');
if (guide) {
  // Look for skip button
  const skip = await page.$('button:has-text("跳过")');
  if (skip) await skip.click();
  await page.waitForTimeout(500);
}

await page.screenshot({ path: OUT_PNG, fullPage: false });

// Check stage 7 bounding box
const stage7 = await page.evaluate(() => {
  const el = document.querySelector('[data-stage="7"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, inViewport: r.top < window.innerHeight && r.bottom > 0 };
});
const customerFrame = await page.evaluate(() => {
  const el = document.querySelector('[data-role="customer-exit-frame"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, height: r.height, inViewport: r.top < window.innerHeight && r.bottom > 0 };
});
console.log(JSON.stringify({ stage7, customerFrame, viewportH: 900 }, null, 2));
await browser.close();
