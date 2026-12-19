// Milestone 4: checks of the component showcase in a real browser (the PR preview build).
// Automated checks are supporting evidence, not proof of full WCAG conformance.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SHOWCASE = '/nutrition-app/pr-preview/pr-1/showcase/';

async function open(page: Page) {
  await page.goto(SHOWCASE);
  await page.evaluate(() => document.fonts.ready);
}

test('interactive controls are at least 44 by 44 CSS px', async ({ page }) => {
  await open(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main [data-specimen] :is(button, a[href], input, [role="radio"], label:has(> input[type="radio"]))')]
      .filter((el) => el.offsetParent !== null && !(el instanceof HTMLInputElement && el.type === 'radio'))
      // A stretched link (::after over its card) is measured by the area it covers.
      .map((el) => ({ el, r: (getComputedStyle(el, '::after').position === 'absolute' ? el.offsetParent! : el).getBoundingClientRect() }))
      .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
      .map(({ el, r }) => `${el.closest('[data-specimen]')?.getAttribute('data-specimen')}: ${el.textContent?.trim() || el.getAttribute('aria-label')} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
  expect(small).toEqual([]);
});

test('keyboard focus is visible', async ({ page }) => {
  await open(page);
  const button = page.getByRole('button', { name: 'Open bottom sheet' });
  await button.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await button.evaluate((el) => getComputedStyle(el).outlineStyle + ' ' + getComputedStyle(el).outlineWidth);
  expect(outline).toMatch(/^solid [1-9]/);
});

for (const width of [320, 360, 393, 430]) {
  test(`no horizontal overflow at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    await open(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Frame checks are each one screen wide; their content must fit too.
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-frame]')].filter((f) => f.scrollWidth > f.clientWidth + 1).map((f) => f.dataset.frame),
    );
    expect(wide).toEqual([]);
  });
}

test('200% text size keeps content and controls usable', async ({ page }) => {
  await open(page);
  const heading = page.locator('[data-frame="home-default"] h2').first();
  const before = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // Text sizes are in rem, so they follow the reader's setting.
  const after = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(after).toBe(before * 2);
  // Food names wrap rather than being cut sideways, and the full name stays available.
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-frame] [title]')].filter((el) => !el.title || el.scrollWidth > el.clientWidth + 1).length,
  );
  expect(clipped).toBe(0);
  await page.getByRole('button', { name: 'Open bottom sheet' }).click();
  await expect(page.getByRole('button', { name: 'Add to Breakfast' })).toBeInViewport();
});

test('bottom sheet: focus moves in, stays in, Escape closes, focus returns', async ({ page }) => {
  await open(page);
  const opener = page.getByRole('button', { name: 'Open bottom sheet' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Review Usual breakfast' });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog') || document.activeElement === document.body)).toBe(true);
  }
  // The body scrolls inside the sheet; the footer action stays reachable.
  await expect(dialog.getByRole('button', { name: 'Add to Breakfast' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('calorie visibility off removes every calorie value and label', async ({ page }) => {
  await open(page);
  // The calorie-aware components; frame checks reproduce Figma with calories shown.
  const ids = ['food-row', 'meal-card-header', 'todays-nutrition', 'saved-meal-card', 'nutrition-value-row'];
  const content = (id: string) => page.locator(`[data-specimen="${id}"] > div`).evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[class*="variantLabel"]').forEach((l) => l.remove());
    return copy.textContent ?? '';
  });
  for (const id of ids) expect(await content(id), id).toMatch(/kcal/);
  await page.getByRole('radio', { name: 'Calories hidden' }).check();
  for (const id of ids) expect(await content(id), id).not.toMatch(/kcal|calorie/i);
  await page.getByRole('button', { name: 'Open bottom sheet' }).click();
  await expect(page.getByRole('dialog')).not.toContainText(/kcal|calorie/i);
});

test('fonts load from the app’s own files, with no request to another host', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173/')) external.push(r.url());
  });
  await open(page);
  expect(external).toEqual([]);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return ['400 16px Figtree', '600 16px Figtree', '400 48px Newsreader'].map((f) => document.fonts.check(f));
  });
  expect(loaded).toEqual([true, true, true]);
});

test('the production build contains no showcase code or assets', () => {
  const dist = join(import.meta.dirname, '..', '..', 'dist');
  const files = readdirSync(dist, { recursive: true, encoding: 'utf8' });
  expect(files.filter((f) => /showcase/i.test(f))).toEqual([]);
  const js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
  expect(js).not.toMatch(/data-specimen|Frame checks|Showcase/);
});

for (const width of [320, 360]) {
  test(`saved meal card values wrap between values and stay readable at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    await open(page);
    const cards = page.locator('[data-specimen="saved-meal-card"] article');
    expect(await cards.count()).toBeGreaterThan(4);
    const problems = await cards.evaluateAll((list) =>
      list.flatMap((card) => {
        const box = card.getBoundingClientRect();
        const line = card.querySelector('p:last-of-type');
        return [...(line?.querySelectorAll('span') ?? [])]
          .map((s) => s.getBoundingClientRect())
          .filter((r) => r.left < box.left - 1 || r.right > box.right + 1)
          .map(() => card.getAttribute('aria-label'));
      }),
    );
    expect(problems).toEqual([]);
    // Caption text stays at its Figma size, not shrunk to fit.
    const size = await cards.first().locator('p').last().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(12);
  });
}
