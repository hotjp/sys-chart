// 抓 3 个 service 的 drawer 截图，确认 L2 已删除、L3 仍可用
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const OUT = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots/post-delete');
import { mkdirSync } from 'node:fs';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.addInitScript(() => window.localStorage.setItem('sys_chart_onboarded', '1'));

for (const svc of ['tag-sense', 'crawler-platform', 'api-gateway']) {
  // L1
  await page.goto(`http://localhost:5173/?service=${svc}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('aside[role=\"complementary\"]');
  await page.screenshot({ path: resolve(OUT, `${svc}-L1.png`) });

  // L3
  await page.goto(`http://localhost:5173/?service=${svc}&level=3`, { waitUntil: 'networkidle' });
  await page.waitForSelector('aside[role=\"complementary\"]');
  await page.screenshot({ path: resolve(OUT, `${svc}-L3.png`) });

  // Buttons present
  const buttons = await page.evaluate(() => {
    const aside = document.querySelector('aside[role=\"complementary\"]');
    if (!aside) return null;
    return Array.from(aside.querySelectorAll('button')).map(b => b.getAttribute('aria-label') || b.textContent?.trim()).filter(Boolean);
  });
  console.log(svc, 'buttons:', buttons);

  // Confirm no L2 anywhere
  const hasL2 = await page.evaluate(() => !!document.querySelector('[aria-label=\"L2 关系\"], #l2-relations, [data-testid=\"l2-relations\"]'));
  const hasLookButton = await page.evaluate(() => document.body.innerText.includes('看它在数据流里怎么连'));
  console.log(svc, 'hasL2:', hasL2, 'hasOldButton:', hasLookButton);
}
await browser.close();
