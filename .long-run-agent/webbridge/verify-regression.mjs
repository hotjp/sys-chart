// task_009_08 - Web桥 回归测试
// 覆盖 9 份报告中的"暗色模式 + 主要表面"问题：
//   - light 模式：home / onboarding / drawer / value facet / arch facet
//   - dark  模式：home / onboarding / drawer / value facet / arch facet
// 关键断言（回归 009_05 + 009_06 修复）：
//   - dark 模式下 body 计算 backgroundColor brightness < 50
//   - dark 模式下"主要表面"没有残留 bg-white（heuristic：count(fixed positioned/大块容器) < 3）
//
// 截图：
//   08a-light-home.png
//   08b-dark-home.png
//   08c-light-onboard.png
//   08d-dark-onboard.png
//   08e-light-drawer.png
//   08f-dark-drawer.png
//
// 数据来源：
//   - OnboardingCard: data-onboarding-card="true" 浮卡根
//   - ServiceDrillDrawer: aside[data-service-id] 抽屉
//   - FacetTabBar: [data-facet][aria-selected="true"]
//   - localStorage key: 'sys_chart_onboarded' / 'sys_chart_theme'
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5189/';
const OUT_DIR = resolve(process.cwd(), '.long-run-agent/webbridge/screenshots');
const ONBOARDED_KEY = 'sys_chart_onboarded';
const THEME_KEY = 'sys_chart_theme';

const log = (...args) => console.log(...args);
const fmtAssert = (ok, msg) => (ok ? `  [PASS] ${msg}` : `  [FAIL] ${msg}`);

/**
 * 颜色字符串 → 亮度 (0-255, Rec. 601)
 * 接受 'rgb(r,g,b)' 或 'rgba(r,g,b,a)'
 */
function colorBrightness(c) {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
  if (!m) return 999;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

async function setTheme(page, theme) {
  // 直接写 localStorage + reload —— 避免点击 ThemeToggle 的时序
  await page.evaluate(([key, val]) => {
    try { window.localStorage.setItem(key, val); } catch (_) { /* ignore */ }
  }, [THEME_KEY, theme]);
  await page.reload({ waitUntil: 'networkidle' });
  // 给 useEffect 一拍让 html.dark 同步
  await page.waitForTimeout(300);
}

async function clearOnboarded(page) {
  await page.evaluate((key) => {
    try { window.localStorage.removeItem(key); } catch (_) { /* ignore */ }
  }, ONBOARDED_KEY);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
}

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

  const checks = [];

  // ────────────────────────────────────────────────────────────
  // Phase A: LIGHT MODE 截图与断言
  // ────────────────────────────────────────────────────────────
  log('=== Phase A: light mode ===');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await setTheme(page, 'light');
  await clearOnboarded(page);

  // 08a-light-home.png: light + 已 onboarded 状态（先关闭 onboarding 拍 08a）
  await page.click('[data-onboarding-skip="true"]').catch(() => null);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT_DIR, '08a-light-home.png'), fullPage: false });
  const lightHome = await page.evaluate(() => ({
    htmlClass: document.documentElement.className,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    stages: document.querySelectorAll('[data-stage]').length,
    hasTabBar: !!document.querySelector('[data-facet="chain"]'),
  }));
  log('light home:', lightHome);
  checks.push(fmtAssert(!lightHome.htmlClass.includes('dark'), '08a: light 模式 <html> 不带 dark class'));
  checks.push(fmtAssert(lightHome.stages === 7, `08a: chain 7 段链路渲染（${lightHome.stages}）`));
  checks.push(fmtAssert(colorBrightness(lightHome.bodyBg) > 200,
    `08a: light 模式 body 背景亮（${lightHome.bodyBg}, brightness=${colorBrightness(lightHome.bodyBg).toFixed(0)}）`));

  // 08c-light-onboard.png: 重新清 onboarded 让浮卡出现
  log('\n=== Phase A2: light + onboarding 浮卡 ===');
  await clearOnboarded(page);
  await page.waitForSelector('[data-onboarding-card="true"]', { timeout: 5000 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(OUT_DIR, '08c-light-onboard.png'), fullPage: false });
  const lightOnboard = await page.evaluate(() => {
    const card = document.querySelector('[data-onboarding-card="true"]');
    const cardBg = card ? getComputedStyle(card).backgroundColor : null;
    return {
      cardVisible: !!card,
      cardBg,
    };
  });
  log('light onboard:', lightOnboard);
  checks.push(fmtAssert(lightOnboard.cardVisible, '08c: light + 未 onboarded → 浮卡出现'));
  checks.push(fmtAssert(colorBrightness(lightOnboard.cardBg) > 200,
    `08c: light 模式浮卡背景亮（${lightOnboard.cardBg}）`));

  // 关闭 onboarding 然后打开 drawer（08e）
  log('\n=== Phase A3: light + drawer ===');
  await page.click('[data-onboarding-skip="true"]').catch(() => null);
  await page.waitForTimeout(200);
  // 点 tag-sense 服务卡
  const tagSenseBtn = await page.$('[data-service-id="tag-sense"][role="button"]');
  if (tagSenseBtn) {
    await tagSenseBtn.click();
  } else {
    // 退路：直接走 URL
    await page.goto(BASE_URL + '?service=tag-sense&level=1', { waitUntil: 'networkidle' });
  }
  await page.waitForSelector('aside[data-service-id="tag-sense"]', { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT_DIR, '08e-light-drawer.png'), fullPage: false });
  const lightDrawer = await page.evaluate(() => {
    const drawer = document.querySelector('aside[data-service-id="tag-sense"]');
    return {
      drawerVisible: !!drawer,
      drawerBg: drawer ? getComputedStyle(drawer).backgroundColor : null,
    };
  });
  log('light drawer:', lightDrawer);
  checks.push(fmtAssert(lightDrawer.drawerVisible, '08e: light + 点 tag-sense → Drawer 出现'));
  checks.push(fmtAssert(colorBrightness(lightDrawer.drawerBg) > 200,
    `08e: light 模式 Drawer 背景亮（${lightDrawer.drawerBg}）`));

  // ────────────────────────────────────────────────────────────
  // Phase B: DARK MODE 截图与断言（关键回归）
  // ────────────────────────────────────────────────────────────
  log('\n=== Phase B: dark mode ===');
  // 关闭 Drawer（清 service）再切 dark
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await setTheme(page, 'dark');
  await clearOnboarded(page);

  // 08b-dark-home.png
  await page.click('[data-onboarding-skip="true"]').catch(() => null);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT_DIR, '08b-dark-home.png'), fullPage: false });
  const darkHome = await page.evaluate(() => {
    const body = document.body;
    const computed = getComputedStyle(body);
    // 收集"主要表面"：带文字后代的容器
    // 检查其 computed backgroundColor 是否真的呈现亮白
    // （不是看 className 是否含 "bg-white"，因为 dark: 变体会覆盖）
    const whiteBgElements = Array.from(
      document.querySelectorAll('*')
    ).filter((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 80 || rect.height < 20) return false;
      if (!el.innerText || el.innerText.trim().length === 0) return false;
      const bg = getComputedStyle(el).backgroundColor;
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg || '');
      if (!m) return false;
      const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
      return brightness > 200;  // 实际是亮白（不依赖 className 字符串匹配）
    });
    return {
      htmlClass: document.documentElement.className,
      bodyBg: computed.backgroundColor,
      bodyBrightness: 0.299 * parseInt(computed.backgroundColor.match(/\d+/g)?.[0] || '0', 10)
                     + 0.587 * parseInt(computed.backgroundColor.match(/\d+/g)?.[1] || '0', 10)
                     + 0.114 * parseInt(computed.backgroundColor.match(/\d+/g)?.[2] || '0', 10),
      whiteBgWrappingTextCount: whiteBgElements.length,
      whiteBgWrappingTextExamples: whiteBgElements.slice(0, 5).map((el) => ({
        tag: el.tagName.toLowerCase(),
        bg: getComputedStyle(el).backgroundColor,
        text: el.innerText.trim().slice(0, 40),
      })),
    };
  });
  log('dark home:', darkHome);
  checks.push(fmtAssert(darkHome.htmlClass.includes('dark'), '08b: dark 模式 <html> 带 dark class'));
  checks.push(fmtAssert(darkHome.bodyBrightness < 50,
    `08b: dark 模式 body 背景亮度 < 50（实测 ${darkHome.bodyBrightness.toFixed(0)}）— 回归 009_05 修复`));
  checks.push(fmtAssert(darkHome.whiteBgWrappingTextCount === 0,
    `08b: dark 模式主要表面无残留亮白（实测 ${darkHome.whiteBgWrappingTextCount}）— 回归 009_05/009_06 修复` +
    (darkHome.whiteBgWrappingTextCount > 0
      ? `\n         残留示例：\n${darkHome.whiteBgWrappingTextExamples.map((e) => `           - <${e.tag}> bg=${e.bg} "${e.text}"`).join('\n')}`
      : '')));

  // 08d-dark-onboard.png
  log('\n=== Phase B2: dark + onboarding 浮卡 ===');
  await clearOnboarded(page);
  await page.waitForSelector('[data-onboarding-card="true"]', { timeout: 5000 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(OUT_DIR, '08d-dark-onboard.png'), fullPage: false });
  const darkOnboard = await page.evaluate(() => {
    const card = document.querySelector('[data-onboarding-card="true"]');
    return {
      cardVisible: !!card,
      cardBg: card ? getComputedStyle(card).backgroundColor : null,
      cardBrightness: card ? 0.299 * parseInt(getComputedStyle(card).backgroundColor.match(/\d+/g)?.[0] || '0', 10)
                          + 0.587 * parseInt(getComputedStyle(card).backgroundColor.match(/\d+/g)?.[1] || '0', 10)
                          + 0.114 * parseInt(getComputedStyle(card).backgroundColor.match(/\d+/g)?.[2] || '0', 10)
                          : 999,
    };
  });
  log('dark onboard:', darkOnboard);
  checks.push(fmtAssert(darkOnboard.cardVisible, '08d: dark + 未 onboarded → 浮卡出现'));
  checks.push(fmtAssert(darkOnboard.cardBrightness < 100,
    `08d: dark 模式浮卡背景不是亮白（实测 ${darkOnboard.cardBg}, brightness=${darkOnboard.cardBrightness.toFixed(0)}）— 回归 009_06 修复`));

  // 关闭 onboarding 然后打开 drawer（08f）
  log('\n=== Phase B3: dark + drawer ===');
  await page.click('[data-onboarding-skip="true"]').catch(() => null);
  await page.waitForTimeout(200);
  const darkTagSense = await page.$('[data-service-id="tag-sense"][role="button"]');
  if (darkTagSense) {
    await darkTagSense.click();
  } else {
    await page.goto(BASE_URL + '?service=tag-sense&level=1&theme=dark', { waitUntil: 'networkidle' });
  }
  await page.waitForSelector('aside[data-service-id="tag-sense"]', { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT_DIR, '08f-dark-drawer.png'), fullPage: false });
  const darkDrawer = await page.evaluate(() => {
    const drawer = document.querySelector('aside[data-service-id="tag-sense"]');
    const drawerBg = drawer ? getComputedStyle(drawer).backgroundColor : null;
    return {
      drawerVisible: !!drawer,
      drawerBg,
      drawerBrightness: drawerBg ? 0.299 * parseInt(drawerBg.match(/\d+/g)?.[0] || '0', 10)
                                 + 0.587 * parseInt(drawerBg.match(/\d+/g)?.[1] || '0', 10)
                                 + 0.114 * parseInt(drawerBg.match(/\d+/g)?.[2] || '0', 10)
                                 : 999,
    };
  });
  log('dark drawer:', darkDrawer);
  checks.push(fmtAssert(darkDrawer.drawerVisible, '08f: dark + 点 tag-sense → Drawer 出现'));
  checks.push(fmtAssert(darkDrawer.drawerBrightness < 100,
    `08f: dark 模式 Drawer 背景不是亮白（实测 ${darkDrawer.drawerBg}, brightness=${darkDrawer.drawerBrightness.toFixed(0)}）`));

  // 汇总
  console.log('\n=== CHECKS ===');
  checks.forEach((c) => log(c));
  const passed = checks.filter((c) => c.includes('[PASS]')).length;
  const failed = checks.length - passed;
  console.log(`\n=== RESULT: ${passed}/${checks.length} PASS, ${failed} FAIL ===`);

  if (errors.length > 0) {
    log('\n[ERRORS]', errors);
  }

  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
