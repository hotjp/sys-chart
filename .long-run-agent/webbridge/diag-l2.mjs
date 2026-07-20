// diag-l2: 对比多个服务 Drawer L2 展开内容
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots/diag-l2');
mkdirSync(OUT_DIR, { recursive: true });

const SERVICES = [
  'crawler-platform',          // stage 2
  'public-opinion-scheduler',  // stage 3
  'data-service',              // stage 4
  'tag-sense',                 // stage 5
  'opinion-service',           // stage 6
  'api-gateway',               // stage 7
  'auth-center',               // stage null
  'phone-control',             // stage null
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const summary = [];
for (const svcId of SERVICES) {
  await page.goto(`http://localhost:5173/?service=${svcId}&level=2`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // try dismiss any overlay
  const skip = await page.$('button:has-text("跳过")');
  if (skip) { await skip.click(); await page.waitForTimeout(200); }

  // wait for either L2 view or "not in chain" message
  const drawer = await page.waitForSelector('aside', { timeout: 5000 }).catch(() => null);
  if (!drawer) {
    summary.push({ svcId, error: 'no drawer' });
    continue;
  }

  // dump L2 relation block text
  const l2Text = await page.evaluate(() => {
    const sec = document.querySelector('[aria-label="L2 关系"]');
    if (!sec) return { found: false };
    const view = sec.querySelector('[data-testid="l2-relations"]');
    return {
      found: true,
      sectionText: sec.innerText,
      viewText: view ? view.innerText : '(no l2-relations testid)',
      cards: view ? Array.from(view.querySelectorAll('[data-stage]')).map(el => ({
        stage: el.getAttribute('data-stage'),
        role: el.getAttribute('data-role') || '',
        text: el.innerText,
      })) : [],
    };
  });

  summary.push({ svcId, ...l2Text });
  await page.screenshot({ path: resolve(OUT_DIR, `${svcId}.png`), fullPage: false });
}

await browser.close();
const outFile = resolve(OUT_DIR, 'summary.json');
writeFileSync(outFile, JSON.stringify(summary, null, 2));
console.log('=== L2 diagnostic summary ===');
for (const s of summary) {
  console.log(`\n--- ${s.svcId} ---`);
  if (s.error) { console.log('ERROR:', s.error); continue; }
  if (!s.found) { console.log('NO L2 SECTION RENDERED'); continue; }
  console.log(s.viewText);
}
console.log('\nWrote:', outFile);
