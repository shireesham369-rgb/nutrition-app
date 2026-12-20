import { expect, test, type Page } from '@playwright/test';

// The same checks run for production and for a pull request preview path.
const bases = [
  { name: 'production', base: '/nutrition-app/' },
  { name: 'PR preview', base: '/nutrition-app/pr-preview/pr-1/' },
];

// Fails the test if any script, style or other asset under the base path fails to load.
function trackAssetFailures(page: Page, base: string) {
  const failures: string[] = [];
  page.on('response', (r) => {
    const url = new URL(r.url());
    if (r.request().resourceType() !== 'document' && url.pathname.startsWith(base) && r.status() >= 400) {
      failures.push(`${r.status()} ${url.pathname}`);
    }
  });
  // A reload cancels loads still in flight (WebKit reports a font cancelled this way); a missing file
  // still shows up above as a 404, and any other network failure is reported here.
  page.on('requestfailed', (r) => {
    const reason = r.failure()?.errorText ?? '';
    if (!/cancel|abort/i.test(reason)) failures.push(`failed ${r.url()} ${reason}`);
  });
  return failures;
}

for (const { name, base } of bases) {
  test.describe(name, () => {
    test('loads the app with all assets', async ({ page }) => {
      const failures = trackAssetFailures(page, base);
      await page.goto(base);
      await expect(page.getByRole('heading', { level: 1, name: 'Your goal' })).toBeVisible();
      expect(failures).toEqual([]);
    });

    test('restores a deep link on refresh and navigates within the base path', async ({ page }) => {
      const failures = trackAssetFailures(page, base);
      // Deep links open once onboarding is done (before that, every path opens onboarding).
      await page.goto(base);
      await page.getByRole('button', { name: 'Skip for now' }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.goto(`${base}some/deep/link?x=1#top`);
      await expect(page.getByTestId('not-found-path')).toHaveText('/some/deep/link');
      await expect(page).toHaveURL(new RegExp(`${base}some/deep/link\\?x=1#top$`));

      await page.reload();
      await expect(page.getByTestId('not-found-path')).toHaveText('/some/deep/link');

      await page.getByRole('link', { name: 'Go to home' }).click();
      // The router drops the trailing slash; a refresh there must still work.
      await expect(page).toHaveURL(new RegExp(`${base.replace(/\/$/, '')}/?$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      expect(failures).toEqual([]);
    });
  });
}

test('captures the 393 px first-launch screenshot', async ({ page }) => {
  await page.goto('/nutrition-app/');
  await expect(page.getByRole('heading', { level: 1, name: 'Your goal' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screenshots/first-launch-393.png', fullPage: true });
});
