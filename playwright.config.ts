import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright e2e 配置（task_008_02）
 *
 * - baseURL: 指向 Vite dev server（默认 5173）
 * - webServer: 自动启动 npm run dev，无需手动开 dev server
 * - 项目：仅跑 Chromium（最小集合；CEO 关键路径不依赖浏览器差异）
 * - 失败时保留 trace / screenshot 归档
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
