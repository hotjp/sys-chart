// task_004_07 - Web桥：切面 3 (value) 顶部 WhyBanner 验证
//
// 验证要点：
//   1. 访问 ?facet=value 切面
//   2. WhyBanner 存在且可见
//   3. 横幅文本包含「这就是中台」（spec 关键句）
//   4. 截图归档：light / dark 两种主题
//
// 数据来源：
//   - src/components/WhyBanner.tsx
//     * data-why-banner="gold"        ← tone（金色，价值切面用）
//     * data-why-banner-text="true"   ← 文本段落
//   - src/App.tsx
//     * 切面 3 在 facet === 'value' 时渲染 <WhyBanner .../>
//     * 父容器 [data-facet-panel="value"] (role="tabpanel")
//   - 暗色模式：<html class="dark"> + ThemeToggle 切换（task_006_03）
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5188/?facet=value';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const REQUIRED_SUBSTR = '这就是中台';

const log = (...args) => console.log(...args);
const fmtAssert = (ok, msg) => (ok ? `  [PASS] ${msg}` : `  [FAIL] ${msg}`);

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });

  const checks = [];

  // ────────────────────────────────────────────────────────
  // 1) light mode：访问 ?facet=value，等待 WhyBanner 出现
  // ────────────────────────────────────────────────────────
  log('=== Light mode: load ?facet=value ===');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // 等切面 3 面板 + 横幅渲染
  await page.waitForSelector('[data-facet-panel="value"]', { timeout: 10_000 });
  // 关掉可能的 onboarding 浮卡（首次访问会出现，但不阻塞渲染）
  const skipBtn = await page.$('button:has-text("跳过")');
  if (skipBtn) {
    await skipBtn.click();
    await page.waitForTimeout(300);
  }
  await page.waitForSelector(
    '[data-facet-panel="value"] [data-why-banner]',
    { timeout: 10_000 }
  );
  await page.waitForTimeout(200);

  const lightShot = resolve(OUT_DIR, '04b-light.png');
  await page.screenshot({ path: lightShot, fullPage: false });

  const lightState = await page.evaluate((SUBSTR) => {
    const panel = document.querySelector('[data-facet-panel="value"]');
    const banner = panel?.querySelector('[data-why-banner]') ?? null;
    const textEl = panel?.querySelector('[data-why-banner-text="true"]') ?? null;
    const text = textEl ? textEl.textContent.trim() : null;
    const rect = banner ? banner.getBoundingClientRect() : null;
    const cs = banner ? getComputedStyle(banner) : null;
    return {
      panelExists: !!panel,
      panelLabel: panel?.getAttribute('aria-label') ?? null,
      bannerExists: !!banner,
      bannerTone: banner?.getAttribute('data-why-banner') ?? null,
      bannerVisible: rect ? rect.width > 0 && rect.height > 0 : false,
      bannerRect: rect ? {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      } : null,
      bannerBg: cs?.backgroundColor ?? null,
      bannerBorderLeft: cs?.borderLeftColor ?? null,
      text,
      textHasSubstr: text ? text.includes(SUBSTR) : false,
      htmlClass: document.documentElement.className,
      url: location.href,
    };
  }, REQUIRED_SUBSTR);

  log('lightState:', JSON.stringify(lightState, null, 2));
  checks.push(fmtAssert(lightState.panelExists, '切面 3 面板 [data-facet-panel="value"] 存在'));
  checks.push(fmtAssert(lightState.bannerExists, 'WhyBanner [data-why-banner] 在切面 3 内渲染'));
  checks.push(fmtAssert(
    lightState.bannerTone === 'gold',
    `WhyBanner tone = gold（实际 ${lightState.bannerTone}）`
  ));
  checks.push(fmtAssert(lightState.bannerVisible, 'WhyBanner 可见（width × height > 0）'));
  checks.push(fmtAssert(lightState.textHasSubstr,
    `横幅文本包含「${REQUIRED_SUBSTR}」`));
  checks.push(fmtAssert(
    lightState.text && lightState.text.startsWith(REQUIRED_SUBSTR),
    '横幅文本以「这就是中台」开头（与 spec 严格一致）'
  ));

  // 复制为规范要求的"主截图"文件名
  const mainShot = resolve(OUT_DIR, '04b-whybanner-facet3.png');
  await page.screenshot({ path: mainShot, fullPage: false });

  // ────────────────────────────────────────────────────────
  // 2) dark mode：点击 ThemeToggle → 切到暗色 → 再截
  // ────────────────────────────────────────────────────────
  log('\n=== Dark mode: toggle theme ===');
  // ThemeToggle 是 header 右侧的按钮，data-theme 在 <span data-theme={theme}>
  // 直接 click header 区的暗色切换按钮（任务 006_03 落地）
  const themeToggle = await page.$('button[aria-label*="主题"], header button');
  if (themeToggle) {
    await themeToggle.click();
    await page.waitForTimeout(400);
  } else {
    log('  [WARN] 未找到 ThemeToggle，跳过暗色截图');
  }

  // 再次确认 WhyBanner 仍可见
  await page.waitForSelector(
    '[data-facet-panel="value"] [data-why-banner]',
    { timeout: 5_000 }
  );
  await page.waitForTimeout(200);

  const darkShot = resolve(OUT_DIR, '04b-dark.png');
  await page.screenshot({ path: darkShot, fullPage: false });

  const darkState = await page.evaluate((SUBSTR) => {
    const panel = document.querySelector('[data-facet-panel="value"]');
    const banner = panel?.querySelector('[data-why-banner]') ?? null;
    const textEl = panel?.querySelector('[data-why-banner-text="true"]') ?? null;
    const text = textEl ? textEl.textContent.trim() : null;
    return {
      bannerVisible: banner
        ? banner.getBoundingClientRect().width > 0
        : false,
      textHasSubstr: text ? text.includes(SUBSTR) : false,
      htmlClass: document.documentElement.className,
    };
  }, REQUIRED_SUBSTR);

  log('darkState:', JSON.stringify(darkState, null, 2));
  checks.push(fmtAssert(darkState.bannerVisible, '暗色模式下 WhyBanner 仍可见'));
  checks.push(fmtAssert(darkState.textHasSubstr,
    '暗色模式下文本仍包含「这就是中台」'));
  checks.push(fmtAssert(
    darkState.htmlClass.includes('dark'),
    '暗色模式下 <html> 含 "dark" class（暗色模式已开启）'
  ));

  // ────────────────────────────────────────────────────────
  // 总结
  // ────────────────────────────────────────────────────────
  const allPass = checks.every((c) => c.startsWith('  [PASS]'));
  const summary = {
    baseUrl: BASE_URL,
    requiredSubstr: REQUIRED_SUBSTR,
    bannerText: lightState.text,
    lightShot: lightShot.replace(process.cwd() + '/', ''),
    darkShot: darkShot.replace(process.cwd() + '/', ''),
    mainShot: mainShot.replace(process.cwd() + '/', ''),
    errors,
    checks,
    pass: allPass,
  };

  console.log('\n=== CHECKS ===');
  checks.forEach((c) => log(c));
  console.log('\n=== SUMMARY ===');
  log(JSON.stringify(summary, null, 2));

  await browser.close();
  if (errors.length > 0) {
    log('\n[ERRORS]', errors);
  }
  if (!allPass) {
    process.exit(2);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
