/**
 * e2e/ceo-flow.spec.ts — CEO 关键路径 6 case（task_008_02）
 *
 * 覆盖 DESIGN.md §14 验收标准的关键交互：
 *   1. 默认进 chain（数据流转）切面，看到 7 段
 *   2. 点 tag-sense → Drawer L1 显示
 *   3. 展开 L2 → URL 有 level=2
 *   4. 展开 L3 → URL 有 level=3
 *   5. 切到 arch → URL facet=arch，service+level 保留
 *   6. 切回 chain → Drawer 仍展开 L3
 *
 * 共用前置：
 *   - 通过 localStorage 标记已 onboarded，避开首屏浮卡
 *   - 每次测试用 `addInitScript` 在每个新上下文里跳过 OnboardingCard
 */

import { test, expect, type Page } from '@playwright/test';

const ONBOARDED_KEY = 'sys_chart_onboarded';

/** 关闭首屏 OnboardingCard（写入 localStorage，让 App 跳过渲染） */
async function skipOnboarding(page: Page): Promise<void> {
  await page.addInitScript((key: string) => {
    window.localStorage.setItem(key, '1');
  }, ONBOARDED_KEY);
}

test.describe('CEO 关键路径 · 5 切面 + 5 级下钻', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page);
  });

  test('test 1: 默认进 chain，看到 7 段', async ({ page }) => {
    await page.goto('/');

    // 等 7 段 StageColumn 渲染完成（每段带 data-stage=1~7）
    for (let s = 1; s <= 7; s++) {
      await expect(page.locator(`[data-stage="${s}"]`).first()).toBeVisible();
    }

    // URL 不带 level / service（首屏未点节点）
    const url = new URL(page.url());
    expect(url.searchParams.get('level')).toBeNull();
    expect(url.searchParams.get('service')).toBeNull();

    // chain Tab 是当前 active
    const chainTab = page.getByTestId('facet-tab-chain');
    await expect(chainTab).toHaveAttribute('aria-selected', 'true');
  });

  test('test 2: 点 tag-sense → Drawer L1 显示', async ({ page }) => {
    await page.goto('/');

    // 点 tag-sense 卡片
    const tagSenseCard = page.locator('[data-service-id="tag-sense"]').first();
    await expect(tagSenseCard).toBeVisible();
    await tagSenseCard.click();

    // Drawer 出现
    const drawer = page.locator('aside[data-service-id="tag-sense"]');
    await expect(drawer).toBeVisible();

    // L1 区块可见（默认 level=1）
    const l1Section = drawer.locator('section[data-level="1"]');
    await expect(l1Section).toBeVisible();

    // L2 / L3 此时未展开
    await expect(drawer.locator('section[data-level="2"]')).toHaveCount(0);
    await expect(drawer.locator('section[data-level="3"]')).toHaveCount(0);

    // URL 写入 level=1
    const url = new URL(page.url());
    expect(url.searchParams.get('level')).toBe('1');
    expect(url.searchParams.get('service')).toBe('tag-sense');
  });

  test('test 3: 展开 L2 → URL 有 level=2', async ({ page }) => {
    await page.goto('/');

    // 进入 Drawer
    await page.locator('[data-service-id="tag-sense"]').first().click();
    const drawer = page.locator('aside[data-service-id="tag-sense"]');
    await expect(drawer).toBeVisible();

    // 点 L2 入口：title="看它在数据流里怎么连"（未展开时文案）
    const l2Button = page.getByRole('button', {
      name: '看它在数据流里怎么连',
    });
    await expect(l2Button).toBeVisible();
    await l2Button.click();

    // L2 区块出现
    const l2Section = drawer.locator('section[data-level="2"]');
    await expect(l2Section).toBeVisible();

    // URL 同步 level=2
    const url = new URL(page.url());
    expect(url.searchParams.get('level')).toBe('2');
    expect(url.searchParams.get('service')).toBe('tag-sense');
  });

  test('test 4: 展开 L3 → URL 有 level=3', async ({ page }) => {
    await page.goto('/');

    // 进入 Drawer
    await page.locator('[data-service-id="tag-sense"]').first().click();
    const drawer = page.locator('aside[data-service-id="tag-sense"]');
    await expect(drawer).toBeVisible();

    // 展开 L2
    await page.getByRole('button', { name: '看它在数据流里怎么连' }).click();
    await expect(drawer.locator('section[data-level="2"]')).toBeVisible();

    // 展开 L3
    const l3Button = page.getByRole('button', { name: '看技术细节' });
    await expect(l3Button).toBeVisible();
    await l3Button.click();

    // L3 区块出现（L2 保持展开）
    const l3Section = drawer.locator('section[data-level="3"]');
    await expect(l3Section).toBeVisible();
    await expect(drawer.locator('section[data-level="2"]')).toBeVisible();

    // URL 同步 level=3
    const url = new URL(page.url());
    expect(url.searchParams.get('level')).toBe('3');
    expect(url.searchParams.get('service')).toBe('tag-sense');
  });

  test('test 5: 切到 arch Tab → URL facet=arch，service+level 保留', async ({
    page,
  }) => {
    // 直接用 URL 还原状态：facet=chain&service=tag-sense&level=3
    await page.goto('/?facet=chain&service=tag-sense&level=3');

    // 确认 Drawer 在 L3 展开
    const drawer = page.locator('aside[data-service-id="tag-sense"]');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('section[data-level="3"]')).toBeVisible();

    // 切到 arch Tab
    const archTab = page.getByTestId('facet-tab-arch');
    await archTab.click();

    // URL：facet=arch，service+level 保留
    const url = new URL(page.url());
    expect(url.searchParams.get('facet')).toBe('arch');
    expect(url.searchParams.get('service')).toBe('tag-sense');
    expect(url.searchParams.get('level')).toBe('3');

    // arch Tab 高亮
    await expect(archTab).toHaveAttribute('aria-selected', 'true');
  });

  test('test 6: 切回 chain → Drawer 仍展开 L3', async ({ page }) => {
    // 还原状态：facet=arch，service+level 保留
    await page.goto('/?facet=arch&service=tag-sense&level=3');

    // 切回 chain
    const chainTab = page.getByTestId('facet-tab-chain');
    await chainTab.click();

    // URL：facet 回到 chain（默认不写），service+level 保留
    const url = new URL(page.url());
    expect(url.searchParams.get('facet')).toBeNull();
    expect(url.searchParams.get('service')).toBe('tag-sense');
    expect(url.searchParams.get('level')).toBe('3');

    // Drawer 仍展开 L3（核心不变式：切面切换不重置下钻）
    const drawer = page.locator('aside[data-service-id="tag-sense"]');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('section[data-level="3"]')).toBeVisible();
    await expect(drawer.locator('section[data-level="2"]')).toBeVisible();

    // chain Tab 重新高亮
    await expect(chainTab).toHaveAttribute('aria-selected', 'true');
  });
});
