// V2 milestone 2a: the Today layouts for review (preview builds only). Checks that each meets the
// approved rules, and with V2_LAYOUT_SCREENSHOTS=1 takes the review screenshots.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGE = '/nutrition-app/pr-preview/pr-1/showcase/today/';
const LAYOUTS = ['a', 'b', 'c', 'd1', 'd2'] as const;
const STATES = ['populated', 'empty', 'meal', 'past', 'partial'] as const;

async function open(page: Page, layout: string, state: string, more = '') {
  await page.goto(`${PAGE}?layout=${layout}&state=${state}&controls=off${more}`);
  await page.evaluate(() => document.fonts.ready);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const layout of LAYOUTS) {
  for (const [state, more] of [...STATES.map((s) => [s, ''] as const), ['past', '&nutrients=open'], ['meal', '&nutrients=open&calories=off'], ['populated', '&targets=none'], ['populated', '&targets=range'], ['partial', '&targets=over&fiber=goal&nutrients=open']] as const) {
    test(`option ${layout}, ${state}${more}: accessible, 44 px targets, fits narrow screens and 200% text`, async ({ page }) => {
      await open(page, layout, state, more);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a[href]')]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ el, r: (getComputedStyle(el, '::after').position === 'absolute' ? el.offsetParent! : el).getBoundingClientRect() }))
          .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
          .map(({ el, r }) => `${el.textContent?.trim() || el.getAttribute('aria-label')} ${Math.round(r.width)}×${Math.round(r.height)}`),
      );
      expect(small).toEqual([]);
      await page.setViewportSize({ width: 320, height: 640 });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.setViewportSize({ width: 393, height: 852 });
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test(`option ${layout}: order, core nutrients, calories hidden`, async ({ page }) => {
    await open(page, layout, 'populated');
    const top = async (name: string) => (await page.getByRole('region', { name, exact: true }).boundingBox())!.y;
    expect(await top("Today's nutrition")).toBeLessThan(await top('Breakfast'));
    if (layout === 'a') expect(await top('Additional nutrients')).toBeLessThan(await top('Breakfast'));
    else if (layout !== 'b') await expect(page.getByRole('region', { name: "Today's nutrition" }).getByRole('button', { name: 'Additional nutrients' })).toHaveAttribute('aria-expanded', 'false');
    else expect(await top('Additional nutrients')).toBeGreaterThan(await top('Snacks'));
    for (const name of ['Calories', 'Protein', 'Carbs', 'Fat', 'Fiber']) await expect(page.getByRole('button', { name: `${name} details` })).toBeVisible();
    await open(page, layout, 'meal', '&calories=off&nutrients=open');
    await expect(page.locator('body')).not.toContainText(/kcal|calorie/i);
  });
}

test('a meal card opens and closes by keyboard, and its foods can be opened', async ({ page }) => {
  await open(page, 'b', 'populated');
  const card = page.getByRole('region', { name: 'Lunch' });
  const toggle = card.getByRole('button', { name: 'Lunch', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await card.getByRole('button', { name: /Brown rice/ }).click();
  await expect(page.getByRole('status')).toContainText('Opens Brown rice, cooked');
  await toggle.click();
  await expect(card.getByRole('button', { name: /Brown rice/ })).toBeHidden();
});

test('option c: opening additional nutrients keeps the meal cards as they were', async ({ page }) => {
  await open(page, 'c', 'populated');
  const toggle = (name: string) => page.getByRole('button', { name, exact: true });
  await toggle('Breakfast').click();
  await toggle('Additional nutrients').click();
  await expect(toggle('Breakfast')).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle('Lunch')).toHaveAttribute('aria-expanded', 'false');
  // Partly known values say so, and each nutrient opens.
  await expect(page.getByRole('region', { name: "Today's nutrition" })).toContainText('at least 13 mg, estimated, unknown for 1 food');
  await toggle('Vitamin C details').click();
  await expect(page.getByRole('status')).toContainText('Opens Vitamin C');
  await toggle('Additional nutrients').click();
  await expect(toggle('Vitamin C details')).toBeHidden();
  await expect(toggle('Breakfast')).toHaveAttribute('aria-expanded', 'true');
});

for (const layout of ['d1', 'd2'] as const) {
  test(`option ${layout}: targets, limits, ranges and missing values read correctly`, async ({ page }) => {
    const card = page.getByRole('region', { name: "Today's nutrition" });
    await open(page, layout, 'populated');
    await expect(card).toContainText('about 1,055 kcal, estimated');
    // Not there yet is not worth a warning, in words or in colour.
    await expect(card).not.toContainText(/below|not reached|above|over /i);
    const colours = () => card.evaluate((el) => [...el.querySelectorAll('[class*="fill"], [class*="ringFill"]')].map((x) => [getComputedStyle(x).backgroundColor, getComputedStyle(x).stroke].join()));
    const normal = await colours();
    await open(page, layout, 'populated', '&targets=over');
    await expect(card).toContainText('Above limit');
    await expect(card).toContainText('Above range');
    expect(await colours()).toEqual(normal);
    await open(page, layout, 'populated', '&targets=range');
    await expect(card).toContainText('In range');
    await expect(card).toContainText('Target reached');
    await open(page, layout, 'populated', '&targets=none');
    await expect(card).not.toContainText(/target|limit|range/i);
    await expect(card.locator('[class*="ringFill"], [class*="track"]')).toHaveCount(0);
    await open(page, layout, 'partial');
    await expect(card).toContainText('at least 360 kcal, unknown for 1 food');
    await expect(card).toContainText('unknown');
    // Fiber moves into Additional nutrients, first, when it is shown by goal only.
    await open(page, layout, 'populated', '&fiber=goal');
    await expect(page.getByRole('button', { name: 'Fiber details' })).toBeHidden();
    await page.getByRole('button', { name: 'Additional nutrients', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Fiber details' })).toBeVisible();
  });
}

test('review screenshots', async ({ page }) => {
  test.skip(!process.env.V2_LAYOUT_SCREENSHOTS, 'only when asked');
  const out = join(import.meta.dirname, '../../docs/review/v2-m2a-layouts');
  mkdirSync(out, { recursive: true });
  const [a, b, c, d1, d2] = LAYOUTS;
  const views = [
    ['1-logged-first-view', 'populated', '', 'Logged: what shows before scrolling'],
    ['2-logged', 'populated', '', 'Logged: whole page'],
    ['3-empty', 'empty', '', 'Empty: whole page'],
    ['4-meal-open', 'meal', '', 'Lunch open: whole page'],
    ['5-past-day', 'past', '', 'Past day with a custom meal: whole page'],
    ['6-additional-open', 'populated', '&nutrients=open', 'Additional nutrients open: whole page'],
    ['7-calories-hidden', 'populated', '&calories=off&nutrients=open', 'Calories hidden, additional nutrients open: whole page'],
    ['d-1-first-view', 'populated', '', 'Logged: what shows before scrolling'],
    ['d-2-meal-open', 'meal', '', 'Lunch open: whole page'],
    ['d-3-empty', 'empty', '', 'Empty: whole page'],
    ['d-4-past-day', 'past', '', 'Past day with a custom meal: whole page'],
    ['d-5-additional-open', 'populated', '&nutrients=open', 'Additional nutrients open: whole page'],
    ['d-6-calories-hidden', 'populated', '&calories=off', 'Calories hidden: whole page'],
    ['d-7-no-targets', 'populated', '&targets=none', 'No targets set: whole page'],
    ['d-8-partly-known', 'partial', '', 'Partly known and unknown values: whole page'],
    ['d-9-in-range', 'populated', '&targets=range', 'Targets reached and in range: whole page'],
    ['d-10-over-limit', 'populated', '&targets=over', 'Above a limit and a range: whole page'],
    ['d-11-fiber-by-goal', 'populated', '&fiber=goal&nutrients=open', 'D1 and D2: fiber shown by goal only, in Additional nutrients'],
  ] as const;
  for (const [file, state, more, title] of views) {
    const layouts = file.startsWith('d-') ? [c, d1, d2] : [a, b, c];
    const shots: string[] = [];
    for (const layout of layouts) {
      await page.setViewportSize({ width: 393, height: 852 });
      await open(page, layout, state, more);
      if (!file.endsWith('first-view')) await page.setViewportSize({ width: 393, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      shots.push((await page.screenshot()).toString('base64'));
    }
    // Side by side, each at its own 393 px width.
    const sheet = await page.context().newPage();
    await sheet.setViewportSize({ width: 1323, height: 900 });
    await sheet.setContent(
      `<style>body{margin:0;padding:24px;background:#fff;color:#222;font:600 18px sans-serif}div{display:flex;gap:40px}p{margin:8px 0}img{display:block;width:393px;border:1px solid #ccc}</style><p>${title}</p><div>${shots
        .map((s, i) => `<section><p>Option ${layouts[i].toUpperCase()}</p><img src="data:image/png;base64,${s}"></section>`)
        .join('')}</div>`,
    );
    await sheet.locator('img').last().evaluate((img: HTMLImageElement) => img.decode());
    await sheet.screenshot({ path: join(out, `${file}.png`), fullPage: true });
    await sheet.close();
  }
});
