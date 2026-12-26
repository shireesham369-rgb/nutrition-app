// V2 milestone 2a: the Today layouts for review (preview builds only). Checks that each meets the
// approved rules, and with V2_LAYOUT_SCREENSHOTS=1 takes the review screenshots.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGE = '/nutrition-app/pr-preview/pr-1/showcase/today/';
const LAYOUTS = ['a', 'b', 'c', 'c2', 'c3', 'd1', 'd2'] as const;
const STATES = ['populated', 'empty', 'meal', 'past', 'partial', 'custom'] as const;

async function open(page: Page, layout: string, state: string, more = '') {
  await page.goto(`${PAGE}?layout=${layout}&state=${state}&controls=off${more}`);
  await page.evaluate(() => document.fonts.ready);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const layout of LAYOUTS) {
  for (const [state, more] of [...STATES.map((s) => [s, ''] as const), ['past', '&nutrients=open'], ['meal', '&nutrients=open&calories=off'], ['populated', '&targets=none'], ['populated', '&targets=range'], ['partial', '&targets=over&cards=fat&nutrients=open']] as const) {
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
    for (const name of ['Calories', 'Protein', 'Carbs', 'Fat', ...(['c2', 'c3', 'd2'].includes(layout) ? [] : ['Fiber'])]) await expect(page.getByRole('button', { name: `${name} details` })).toBeVisible();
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
  });
}

test('option d2: fiber is in additional nutrients only, with its target and missing values', async ({ page }) => {
  const card = page.getByRole('region', { name: "Today's nutrition" });
  const fiber = card.getByRole('button', { name: 'Fiber details' });
  const toggle = card.getByRole('button', { name: 'Additional nutrients', exact: true });
  await open(page, 'd2', 'populated');
  await expect(fiber).toBeHidden();
  await expect(card).toContainText('Fiber, vitamin C, vitamin D and 4 more');
  await toggle.click();
  for (const name of ['Fiber', 'Vitamin C', 'Vitamin D', 'Calcium', 'Iron', 'Magnesium', 'Potassium']) await expect(card.getByRole('button', { name: `${name} details` })).toBeVisible();
  await expect(card).toContainText('at least 10 g');
  await expect(card).toContainText('Target 28 g');
  await fiber.click();
  await expect(page.getByRole('status')).toContainText('Opens Fiber');
  await card.getByRole('button', { name: 'Choose nutrients' }).click();
  await expect(page.getByRole('status')).toContainText('choose which nutrients');
  await card.getByRole('button', { name: 'All nutrients' }).click();
  await expect(page.getByRole('status')).toContainText('complete list');
});

test.describe('option c2, the refined option c', () => {
  const header = (page: Page) => page.getByRole('region', { name: "Today's nutrition" });

  test('the first two meal cards are in the first view, whole, on typical and short phones', async ({ page }) => {
    for (const [width, height, states] of [[393, 852, ['populated', 'empty', 'custom', 'partial', 'past']], [390, 740, ['populated', 'empty', 'custom']], [360, 740, ['populated', 'empty']]] as const) {
      await page.setViewportSize({ width, height });
      for (const state of states) {
        await open(page, 'c2', state);
        const nav = (await page.getByRole('navigation').boundingBox())!.y;
        const second = await page.getByRole('region', { name: 'Meals', exact: true }).getByRole('region').nth(1).boundingBox();
        expect(second!.y + second!.height, `${width}×${height} ${state}`).toBeLessThanOrEqual(nav);
      }
    }
  });

  test('says what is eaten, left and aimed for, in every case', async ({ page }) => {
    const card = header(page);
    await open(page, 'c2', 'populated');
    await expect(card).toContainText('Calories: consumed about 1,055 kcal, estimated. Target 2,400 kcal. Remaining: about 1,345 kcal.');
    await expect(card).not.toContainText(/below|not reached|above|exercise|burned/i);
    await open(page, 'c2', 'empty');
    await expect(card).toContainText('consumed no entries. Target 2,400 kcal. Remaining: 2,400 kcal.');
    await open(page, 'c2', 'partial');
    await expect(card).toContainText('consumed at least 360 kcal, unknown for 1 food. Target 2,400 kcal. Remaining: up to 2,040 kcal.');
    await expect(card).toContainText('1 food unknown');
    await open(page, 'c2', 'populated', '&targets=over');
    await expect(card).toContainText('Limit 1,000 kcal. Above limit: about 55 kcal.');
    await expect(card).toContainText('Above range');
    await open(page, 'c2', 'populated', '&targets=range');
    await expect(card).toContainText('Range 900–1,200 kcal. In range: about 145 kcal left.');
    await expect(card).toContainText('Target reached');
    await open(page, 'c2', 'populated', '&targets=none');
    await expect(card).toContainText('Calories: about 1,055 kcal, estimated. No target set.');
    await expect(card.locator('[class*="arc"], [class*="bar"]')).toHaveCount(0);
  });

  test('hiding calories gives their space back', async ({ page }) => {
    await open(page, 'c2', 'populated');
    const shown = (await header(page).boundingBox())!.height;
    await open(page, 'c2', 'populated', '&calories=off');
    expect((await header(page).boundingBox())!.height).toBeLessThan(shown - 100);
  });

  test('additional nutrients open inside the header and leave the meal cards alone', async ({ page }) => {
    await open(page, 'c2', 'populated');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(header(page)).toContainText('Fiber, vitamins & minerals');
    await expect(button('Fiber details')).toBeHidden();
    await button('Breakfast').click();
    await button('Additional nutrients').click();
    for (const name of ['Fiber', 'Vitamin C', 'Vitamin D', 'Calcium', 'Iron', 'Magnesium', 'Potassium']) await expect(header(page).getByRole('button', { name: `${name} details` })).toBeVisible();
    await expect(button('Breakfast')).toHaveAttribute('aria-expanded', 'true');
    await expect(button('Lunch')).toHaveAttribute('aria-expanded', 'false');
    await button('Additional nutrients').click();
    await expect(button('Breakfast')).toHaveAttribute('aria-expanded', 'true');
    await button('All nutrients').click();
    await expect(page.getByRole('status')).toContainText('complete list');
  });

  test('meal cards show fat and fiber, and add, repeat, save and open foods', async ({ page }) => {
    await open(page, 'c2', 'meal');
    const lunch = page.getByRole('region', { name: 'Lunch' });
    await expect(lunch).toContainText(/kcal.*carbs.*protein.*fat.*fiber/);
    const said = page.getByRole('status');
    for (const [press, says] of [[lunch.getByRole('button', { name: /Brown rice/ }), 'Delete with Undo'], [lunch.getByRole('button', { name: 'Save as meal' }), 'save to My Menu'], [lunch.getByRole('button', { name: 'Add food to Lunch' }), 'add food to Lunch'], [page.getByRole('button', { name: "Repeat yesterday's dinner" }), 'reviewed before adding'], [page.getByRole('button', { name: 'Manage meals' }), 'meal categories']] as const) {
      await press.click();
      await expect(said).toContainText(says);
    }
  });

  test('the docked Add button never covers a meal; the floating one steps aside while scrolling down', async ({ page }) => {
    await open(page, 'c2', 'populated');
    const add = page.getByRole('button', { name: 'Log food', exact: true });
    expect((await add.boundingBox())!.y).toBeGreaterThanOrEqual((await page.getByRole('navigation').boundingBox())!.y - 1);
    await add.click();
    await expect(page.getByRole('status')).toContainText('Opens search');
    await open(page, 'c2', 'meal', '&add=floating');
    await expect(add).toHaveCSS('opacity', '1');
    await page.evaluate(() => window.scrollTo(0, 120));
    await expect(add).toHaveCSS('opacity', '0');
    await page.evaluate(() => window.scrollTo(0, 60));
    await expect(add).toHaveCSS('opacity', '1');
    // At the very end it is back, with everything readable above it.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(add).toHaveCSS('opacity', '1');
  });

  test('larger text stacks the cards and cuts nothing off', async ({ page }) => {
    for (const state of ['populated', 'partial', 'custom']) {
      await open(page, 'c2', state, '&text=large&nutrients=open');
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      const cut = await header(page).evaluate((el) => [...el.querySelectorAll<HTMLElement>('[class*="macro"], [class*="side"]')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent));
      expect(cut).toEqual([]);
    }
  });

  test('the color proposal is accessible', async ({ page }) => {
    await page.goto(`${PAGE}?view=colours`);
    await expect(page.getByRole('heading', { name: 'Nutrient color proposal' })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe('option c3, the calmer c2', () => {
  const header = (page: Page) => page.getByRole('region', { name: "Today's nutrition" });
  const meals = (page: Page) => page.getByRole('region', { name: 'Meals', exact: true });
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

  test('collapsed meals show only calories, or the number of foods when calories are hidden', async ({ page }) => {
    await open(page, 'c3', 'populated');
    const text = () => meals(page).evaluate((el) => (el as HTMLElement).innerText);
    expect(await text()).toContain('351 kcal');
    expect(await text()).toContain('Nothing logged yet');
    expect(await text()).not.toMatch(/≈|protein|carbs|fat\b|fiber/i);
    // The summary has no estimate marks either.
    expect(await header(page).evaluate((el) => (el as HTMLElement).innerText)).not.toMatch(/≈|estimate/i);
    await expect(button(page, "Repeat yesterday's dinner")).toBeVisible();
    await open(page, 'c3', 'populated', '&calories=off');
    expect(await text()).toContain('2 foods');
    await open(page, 'c3', 'partial');
    expect(await text()).toContain('at least 180 kcal');
  });

  test('an open meal shows its nutrients, all of them in a sheet, its foods, save and repeat', async ({ page }) => {
    await open(page, 'c3', 'meal');
    const lunch = page.getByRole('region', { name: 'Lunch', exact: true });
    await expect(lunch).toContainText(/carbs.*protein.*fat.*fiber.*View all nutrients.*Chicken.*Save meal.*Repeat meal/);
    // Estimates are kept where the detail is.
    await expect(lunch).toContainText('≈57 g');
    await button(page, 'View all nutrients in Lunch').click();
    const sheet = page.getByRole('dialog', { name: 'Lunch nutrients' });
    for (const name of ['Calories', 'Added sugars', 'Vitamin B12', 'Selenium']) await expect(sheet).toContainText(name);
    await expect(sheet.getByRole('region')).toHaveCount(4);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(button(page, 'Lunch')).toHaveAttribute('aria-expanded', 'true');
    await lunch.getByRole('button', { name: /Brown rice/ }).click();
    await expect(page.getByRole('status')).toContainText('Delete with Undo');
  });

  test('zero, partly known, limits, ranges and no targets are told apart', async ({ page }) => {
    const card = header(page);
    await open(page, 'c3', 'empty');
    await expect(card).toContainText('Calories: consumed 0 kcal, nothing logged. Target 2,400 kcal. Remaining: 2,400 kcal.');
    await expect(card).not.toContainText(/unknown/i);
    await open(page, 'c3', 'partial');
    await expect(card).toContainText('consumed at least 360 kcal, unknown for 1 food. Target 2,400 kcal. Remaining: up to 2,040 kcal.');
    await expect(card).toContainText('1 food has unknown values');
    await expect(card).toContainText('at least 48 g, unknown for 1 food. Range 250–320 g.');
    await open(page, 'c3', 'populated');
    await expect(card).toContainText('Limit 80 g.');
    await expect(card).not.toContainText(/below|not reached|above|has unknown|exercise/i);
    await open(page, 'c3', 'populated', '&targets=over');
    await expect(card).toContainText('Above limit: 55 kcal.');
    await expect(card).toContainText('Above range');
    await open(page, 'c3', 'populated', '&targets=range');
    await expect(card).toContainText('In range: 145 kcal left.');
    await open(page, 'c3', 'populated', '&targets=none');
    await expect(card).toContainText('Calories: 1,055 kcal. No target set.');
    await expect(card.locator('[class*="arc"], [class*="bar"]')).toHaveCount(0);
  });

  test('additional nutrients and meals open independently, and the past day has its own insight', async ({ page }) => {
    await open(page, 'c3', 'populated');
    await button(page, 'Breakfast').click();
    await button(page, 'Additional nutrients').click();
    for (const name of ['Fiber', 'Vitamin C', 'Vitamin D', 'Calcium', 'Iron', 'Magnesium', 'Potassium']) await expect(button(page, `${name} details`)).toBeVisible();
    await expect(button(page, 'Breakfast')).toHaveAttribute('aria-expanded', 'true');
    await button(page, 'View all nutrients for the day').click();
    await expect(page.getByRole('status')).toContainText('complete list');
    await expect(page.getByRole('region', { name: 'Insight' })).toContainText("You've reached about 60% of your protein target.");
    await open(page, 'c3', 'partial');
    await expect(page.getByRole('region', { name: 'Insight' })).toContainText("You've reached 12% of your protein target.");
    await open(page, 'c3', 'past');
    await expect(page.getByRole('region', { name: 'Insight' })).toContainText('You reached about 9');
    await expect(page.getByRole('region', { name: 'Insight' })).toContainText('that day');
    await expect(page.getByRole('region', { name: 'Insight' })).not.toContainText(/today|so far/i);
  });

  test('edges line up, macro cards are equal, and nothing covers a meal', async ({ page }) => {
    for (const width of [393, 360, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await open(page, 'c3', 'populated');
      const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
      const macros = await page.locator('[class*="_macro_"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height]));
      expect(macros).toHaveLength(3);
      for (const m of macros) expect(Math.abs(m[0] - macros[0][0]) + Math.abs(m[1] - macros[0][1])).toBeLessThan(0.1);
      const meal = await box(page.getByRole('region', { name: 'Breakfast', exact: true }));
      const insight = await box(page.getByRole('region', { name: 'Insight' }));
      expect([meal.x, insight.x, width - meal.x - meal.width, width - insight.x - insight.width]).toEqual([16, 16, 16, 16]);
      const add = await box(button(page, 'Log food'));
      expect(add.y).toBeGreaterThanOrEqual((await box(page.getByRole('navigation'))).y);
      expect(Math.min(add.width, add.height)).toBeGreaterThanOrEqual(44);
    }
  });

  test('larger text cuts nothing off', async ({ page }) => {
    for (const width of [393, 320]) {
      await page.setViewportSize({ width, height: 852 });
      for (const state of ['populated', 'partial', 'custom', 'meal']) {
        await open(page, 'c3', state, '&text=large&nutrients=open');
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        const cut = await header(page).evaluate((el) => [...el.querySelectorAll<HTMLElement>('[class*="macro"], [class*="side"]')].filter((x) => getComputedStyle(x).display !== 'inline' && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
        expect(cut).toEqual([]);
      }
    }
  });
});

test('review controls and demo data stay out of the app', () => {
  const root = join(import.meta.dirname, '../..');
  const files = (dir: string) => readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' }).map((f) => join(dir, f));
  // Nothing in the app imports the showcase.
  const app = files('src').filter((f) => /\.tsx?$/.test(f) && !f.startsWith(join('src', 'showcase')));
  expect(app.length).toBeGreaterThan(0);
  expect(app.filter((f) => /(from|import)\s*\(?['"][^'"]*showcase\//.test(readFileSync(join(root, f), 'utf8')))).toEqual([]);
  // The production build has no showcase page and none of its text. The preview build shows the text is there to find.
  const built = (dir: string) => files(dir).filter((f) => /\.(js|html)$/.test(f));
  const withControls = (dir: string) => built(dir).filter((f) => /Review controls|Layout preview with demo data|Load sample data|Try an interrupted update/.test(readFileSync(join(root, f), 'utf8')));
  expect(withControls('dist-pr-sim').length).toBeGreaterThan(0);
  expect(withControls('dist')).toEqual([]);
  expect(files('dist').filter((f) => /showcase/i.test(f))).toEqual([]);
});

test('review screenshots', async ({ page }) => {
  test.skip(!process.env.V2_LAYOUT_SCREENSHOTS, 'only when asked');
  const out = join(import.meta.dirname, '../../docs/review/v2-m2a-layouts');
  mkdirSync(out, { recursive: true });
  // Each sheet shows C3 only. The sheets of earlier rounds stay as they were reviewed.
  const sheets = [
    ['c3-1-first-view', [['Populated Today', 'populated', ''], ['Empty Today', 'empty', ''], ['Calories hidden', 'populated', '&calories=off']]],
    ['c3-2-meals', [['Populated, whole page', 'populated', ''], ['Expanded meal', 'meal', ''], ['View all nutrients', 'meal', '#sheet']]],
    ['c3-3-nutrients', [['Additional nutrients expanded', 'populated', '&nutrients=open'], ['Incomplete nutrient data', 'partial', ''], ['No nutrition targets', 'populated', '&targets=none']]],
    ['c3-4-days-and-targets', [['Historical date', 'past', ''], ['Custom meal categories', 'custom', ''], ['Range and target reached', 'populated', '&targets=range'], ['Above limits', 'populated', '&targets=over']]],
    ['c3-5-text-and-sizes', [['Larger text', 'meal', '&text=large'], ['360 px wide', 'populated', '#360'], ['320 px wide', 'custom', '#320']]],
    ['c3-6-background', [['Warm white (recommended)', 'populated', ''], ['Neutral', 'populated', '&page=neutral']]],
  ] as const;
  for (const [file, views] of sheets) {
    const shots: string[] = [];
    for (const [, state, more] of views) {
      const [query, extra] = more.split('#');
      const width = Number(extra) || 393;
      await page.setViewportSize({ width, height: 852 });
      await open(page, 'c3', state, query);
      if (extra === 'sheet') {
        await page.getByRole('button', { name: 'View all nutrients in Lunch' }).click();
        await page.waitForTimeout(500);
      } else if (!file.endsWith('first-view')) {
        await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      }
      shots.push((await page.screenshot()).toString('base64'));
    }
    // Side by side, each at its own 393 px width.
    const sheet = await page.context().newPage();
    await sheet.setViewportSize({ width: 48 + views.length * 433 - 40, height: 900 });
    await sheet.setContent(
      `<style>body{margin:0;padding:24px;background:#fff;color:#222;font:600 18px sans-serif}div{display:flex;gap:40px}p{margin:8px 0}img{display:block;zoom:.5;border:1px solid #ccc}</style><div>${shots
        .map((s, i) => `<section><p>${views[i][0]}</p><img src="data:image/png;base64,${s}"></section>`)
        .join('')}</div>`,
    );
    await sheet.locator('img').last().evaluate((img: HTMLImageElement) => img.decode());
    await sheet.screenshot({ path: join(out, `${file}.png`), fullPage: true });
    await sheet.close();
  }
});
