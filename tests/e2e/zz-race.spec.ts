// TEMPORARY investigation (to be removed): does text typed right after search opens survive, in WebKit?
import { expect, test } from '@playwright/test';
test.use({ serviceWorkers: 'allow' });
test('typed text survives opening search', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit');
  test.setTimeout(240_000);
  await page.goto('/nutrition-app/');
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const log: string[] = [];
  let lost = 0;
  for (let i = 0; i < 25; i++) {
    await page.goto('/nutrition-app/log-food?meal=lunch');
    const box = page.getByRole('searchbox');
    await box.waitFor();
    const before = await page.evaluate(() => {
      const el = document.querySelector('input[type=search]') as HTMLInputElement;
      el.dataset.mark = 'first';
      (window as any).__events = [];
      const ev = (window as any).__events as string[];
      new MutationObserver(() => ev.push(`dom ${performance.now().toFixed(0)} same=${document.querySelector('input[type=search]') === el}`)).observe(document.querySelector('main')!, { childList: true, subtree: true });
      return location.search;
    });
    await box.fill('egg whole raw');
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => {
      const el = document.querySelector('input[type=search]') as HTMLInputElement;
      return { value: el.value, same: el.dataset.mark === 'first', search: location.search, events: ((window as any).__events as string[]).slice(0, 12) };
    });
    if (after.value !== 'egg whole raw') {
      lost++;
      log.push(`LOST ${i}: before=${before} after=${JSON.stringify(after)}`);
    }
  }
  console.log(`RACE RESULT lost=${lost}\n${log.join('\n')}`);
  expect(lost).toBe(0);
});
