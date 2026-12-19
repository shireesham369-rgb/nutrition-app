import { defineConfig, devices } from '@playwright/test';

// No browser path is set here: in the Claude cloud the preinstalled browser is
// found through PLAYWRIGHT_BROWSERS_PATH, and GitHub Actions installs its own.
//
// Engines (Milestone 7): the Claude cloud has only Chromium, so locally the suite runs in Chromium.
// GitHub Actions sets PW_ENGINES=all and runs it in Chromium, Firefox and WebKit (Safari's engine),
// plus phone emulation (Pixel 7 in Chromium, iPhone 15 in WebKit) for the offline and flow tests.
// These are browser engines driven by Playwright, not the real Safari, Chrome or Firefox apps on phones;
// the real-device pass is in docs/release/device-checklist.md.
const all = process.env.PW_ENGINES === 'all';

// Baseline for visual comparison with the 393 pt Figma frames.
const baseline = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 };
const phoneTests = ['offline.spec.ts', 'flows.spec.ts'];

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    // Service workers are blocked by default so request interception in the screen and flow tests sees
    // every request. The offline tests (offline.spec.ts) allow them.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...baseline } },
    ...(all
      ? [
          { name: 'firefox', use: { browserName: 'firefox' as const, ...baseline } },
          { name: 'webkit', use: { browserName: 'webkit' as const, ...baseline } },
          { name: 'pixel-7', testMatch: phoneTests, use: { ...devices['Pixel 7'] } },
          { name: 'iphone-15', testMatch: phoneTests, use: { ...devices['iPhone 15'] } },
        ]
      : []),
  ],
  webServer: {
    command: 'node scripts/serve-pages.mjs',
    url: 'http://localhost:4173/nutrition-app/',
    reuseExistingServer: !process.env.CI,
  },
});
