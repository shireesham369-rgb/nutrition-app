import { defineConfig } from '@playwright/test';

// No browser path is set here: in the Claude cloud the preinstalled browser is
// found through PLAYWRIGHT_BROWSERS_PATH, and GitHub Actions installs its own.
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    browserName: 'chromium',
    // Baseline for visual comparison with the 393 pt Figma frames.
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 2,
    trace: 'off',
    // Service workers are blocked by default so request interception in the screen and flow tests sees
    // every request. The offline tests (offline.spec.ts) allow them.
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'node scripts/serve-pages.mjs',
    url: 'http://localhost:4173/nutrition-app/',
    reuseExistingServer: !process.env.CI,
  },
});
