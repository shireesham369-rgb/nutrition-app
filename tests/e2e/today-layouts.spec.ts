// V2 milestone 2a: the Today layouts for review (preview builds only). Checks that each meets the
// approved rules, and with V2_LAYOUT_SCREENSHOTS=1 takes the review screenshots.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGE = '/nutrition-app/pr-preview/pr-1/showcase/today/';
const LAYOUTS = ['a', 'b', 'c'] as const;
const STATES = ['populated', 'empty', 'meal', 'past'] as const;

async function open(page: Page, layout: string, state: string, more = '') {
  await page.goto(`${PAGE}?layout=${layout}&state=${state}&controls=off${more}`);
  await page.evaluate(() => document.fonts.ready);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const layout of LAYOUTS) {
  for (const [state, more] of [...STATES.map((s) => [s, ''] as const), ['past', '&nutrients=open'], ['meal', '&nutrients=open&calories=off']] as const) {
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
    else if (layout === 'c') await expect(page.getByRole('region', { name: "Today's nutrition" }).getByRole('button', { name: 'Additional nutrients' })).toHaveAttribute('aria-expanded', 'false');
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

test('review screenshots', async ({ page }) => {
  test.skip(!process.env.V2_LAYOUT_SCREENSHOTS, 'only when asked');
  const out = join(import.meta.dirname, '../../docs/review/v2-m2a-layouts');
  mkdirSync(out, { recursive: true });
  const views = [
    ['1-logged-first-view', 'populated', '', 'Logged: what shows before scrolling'],
    ['2-logged', 'populated', '', 'Logged: whole page'],
    ['3-empty', 'empty', '', 'Empty: whole page'],
    ['4-meal-open', 'meal', '', 'Lunch open: whole page'],
    ['5-past-day', 'past', '', 'Past day with a custom meal: whole page'],
    ['6-additional-open', 'populated', '&nutrients=open', 'Additional nutrients open: whole page'],
    ['7-calories-hidden', 'populated', '&calories=off&nutrients=open', 'Calories hidden, additional nutrients open: whole page'],
  ] as const;
  for (const [file, state, more, title] of views) {
    const shots: string[] = [];
    for (const layout of LAYOUTS) {
      await page.setViewportSize({ width: 393, height: 852 });
      await open(page, layout, state, more);
      if (!file.startsWith('1')) await page.setViewportSize({ width: 393, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      shots.push((await page.screenshot()).toString('base64'));
    }
    // Side by side, each at its own 393 px width.
    const sheet = await page.context().newPage();
    await sheet.setViewportSize({ width: 1323, height: 900 });
    await sheet.setContent(
      `<style>body{margin:0;padding:24px;background:#fff;color:#222;font:600 18px sans-serif}div{display:flex;gap:40px}p{margin:8px 0}img{display:block;width:393px;border:1px solid #ccc}</style><p>${title}</p><div>${shots
        .map((s, i) => `<section><p>Option ${LAYOUTS[i].toUpperCase()}</p><img src="data:image/png;base64,${s}"></section>`)
        .join('')}</div>`,
    );
    await sheet.locator('img').last().evaluate((img: HTMLImageElement) => img.decode());
    await sheet.screenshot({ path: join(out, `${file}.png`), fullPage: true });
    await sheet.close();
  }
});
