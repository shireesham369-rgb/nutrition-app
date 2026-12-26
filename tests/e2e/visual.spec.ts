// Visual regression (Milestone 7, decision D4): the nine Figma screens and the approved M5 and M6
// states, compared on every pull request against committed baselines (visual.spec.ts-snapshots/).
// Chromium only, at the 393 CSS px baseline with deviceScaleFactor 2, on a fixed date with the preview's
// sample week, so the pictures do not change from day to day. After an approved visual change, update
// the baselines with: npx playwright test tests/e2e/visual.spec.ts --update-snapshots
// Text rendering differs slightly between machines, so GitHub Actions compares against its own baselines
// (*-chromium-linux-ci.png) and the Claude cloud against *-chromium-linux.png. When CI finds no baseline
// it writes one, fails, and prints the new pictures in its log, to be reviewed and committed.
// Each picture is a soft check, so one run reports (and writes) every picture that differs.
import { expect, test, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

test.skip(({ browserName }) => browserName !== 'chromium', 'Baselines are Chromium renders');
test.skip(({ isMobile }) => isMobile, 'Baselines are at the 393 px desktop-emulated baseline');

const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const FIXED = new Date('2026-12-18T12:00:00');
const CHICKEN = 'sr:171477';

/** Starts the page's clock at FIXED and lets it run (a frozen clock would give every entry one timestamp). */
async function fixedDate(page: Page) {
  await page.clock.install({ time: FIXED });
  await page.clock.resume();
}

async function sample(page: Page) {
  await fixedDate(page);
  await page.goto(PREVIEW);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.goto(`${PREVIEW}profile`);
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  // The sample-data confirmation toast is not part of any screen.
  for (const b of await page.getByRole('button', { name: 'Dismiss' }).all()) await b.click();
}

/** The whole page at 393 px: the viewport is stretched to the page, as in the M5 and M6 review shots. */
async function matches(page: Page, name: string, fullPage = true, mask: ReturnType<Page['locator']>[] = []) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  if (fullPage) {
    // Again while the page still grows: stored foods can arrive after the first measurement.
    await expect(async () => {
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 393, height: Math.max(852, height) });
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(Math.max(852, height));
      await page.evaluate(() => window.scrollTo(0, 0));
    }).toPass();
  }
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01, threshold: 0.2, mask });
  await page.setViewportSize({ width: 393, height: 852 });
}

const SCREENS: Array<[string, string, RegExp | string]> = [
  ['today', '', 'Today'],
  ['nutrition-details', 'nutrition', /.+/],
  ['meals', 'meals', 'Your meals'],
  ['food-search', 'log-food?meal=lunch', 'Log food'],
  ['food-details', `log-food/food/${encodeURIComponent(CHICKEN)}?meal=lunch`, /.+/],
  ['my-menu', 'menu', /.+/],
  ['create-meal', 'menu/meals/new', /.+/],
  ['progress-week', 'progress', 'Progress'],
  ['progress-month', 'progress?view=month', 'Progress'],
  ['recipe-builder', 'menu/recipes/new', /.+/],
  ['custom-food', 'menu/custom/new', /.+/],
  ['archived', 'menu/archived', /.+/],
];

test('screens match their approved baselines', async ({ page }) => {
  test.setTimeout(180_000);
  await sample(page);
  for (const [name, path, heading] of SCREENS) {
    await page.goto(`${PREVIEW}${path}`);
    await expect(page.getByRole('heading', { level: 1, name: heading }).first()).toBeVisible();
    await expect(page.getByText(/Loading foods/)).toHaveCount(0);
    await matches(page, name);
  }
});

test('sheets and states match their approved baselines', async ({ page }) => {
  test.setTimeout(120_000);
  await sample(page);
  await page.goto(PREVIEW);
  await openMeals(page);
  await matches(page, 'today-open');
  await page.getByRole('button', { name: 'Add food to Dinner' }).click();
  await expect(page.getByRole('heading', { name: 'Recent in Dinner' })).toBeVisible();
  await matches(page, 'search-recent-in-dinner');
  await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^(Repeat|Add again)$/ })).toBeEnabled();
  await matches(page, 'sheet-repeat-review', false);
  await page.keyboard.press('Escape');
  await page.goto(PREVIEW);
  await openMeals(page);
  await page.getByRole('region', { name: 'Breakfast', exact: true }).getByRole('button', { name: /·|g\)/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Edit entry' })).toBeVisible();
  // The screen behind the sheet, always at the same place.
  await page.evaluate(() => window.scrollTo(0, 0));
  await matches(page, 'sheet-entry-edit', false);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Previous day' }).click();
  await page.getByRole('button', { name: /choose a date$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Choose a date' }).getByRole('button', { name: /, today, Logged$/ })).toBeVisible();
  await matches(page, 'today-calendar', false);
});

test('Profile matches its approved baseline (storage usage masked: it differs by device)', async ({ page }) => {
  await sample(page);
  await page.goto(`${PREVIEW}profile`);
  await expect(page.getByTestId('storage-note')).toBeVisible();
  // A review tool in previews only, not part of the approved screen.
  await page.getByTestId('try-update').evaluate((e: HTMLElement) => (e.style.display = 'none'));
  await matches(page, 'profile', true, [page.getByTestId('storage-note').locator('p').first()]);
});

test('onboarding matches its approved baseline', async ({ page }) => {
  await fixedDate(page);
  await page.goto(PREVIEW);
  await expect(page.getByRole('button', { name: 'Skip for now' }).first()).toBeVisible();
  await matches(page, 'onboarding-goal');
});
