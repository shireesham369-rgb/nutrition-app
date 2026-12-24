// V2 milestone 2a: the Today layouts for review (preview builds only). Checks that each meets the
// approved rules, and with V2_LAYOUT_SCREENSHOTS=1 takes the review screenshots.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGE = '/nutrition-app/pr-preview/pr-1/showcase/today/';
const LAYOUTS = ['a', 'b', 'c', 'c2', 'd1', 'd2'] as const;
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
    for (const name of ['Calories', 'Protein', 'Carbs', 'Fat', ...(layout === 'd2' || layout === 'c2' ? [] : ['Fiber'])]) await expect(page.getByRole('button', { name: `${name} details` })).toBeVisible();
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
  // Each sheet shows C2 only. The sheets of earlier rounds stay as they were reviewed.
  const sheets = [
    ['c2-1-first-view', [['Populated Today', 'populated', ''], ['Empty Today', 'empty', ''], ['Calories hidden', 'populated', '&calories=off']]],
    ['c2-2-days-and-meals', [['Expanded meal', 'meal', ''], ['Historical date', 'past', ''], ['Custom meal categories', 'custom', '']]],
    ['c2-3-nutrients', [['Additional nutrients expanded', 'populated', '&nutrients=open'], ['Estimated and incomplete', 'partial', '&nutrients=open'], ['No nutrition targets', 'populated', '&targets=none']]],
    ['c2-4-targets-and-text', [['In range, target reached', 'populated', '&targets=range'], ['Above limits', 'populated', '&targets=over'], ['Larger text', 'populated', '&text=large']]],
    ['c2-5-choices', [['Add beside the tabs (recommended)', 'populated', ''], ['Floating Add', 'populated', '&add=floating'], ['Olive bars only', 'populated', '&colours=existing']]],
    ['c2-6-colors', [['Color proposal', 'populated', '&view=colours'], ['Proposed colors', 'populated', ''], ['Slightly darker (recommended)', 'populated', '&colours=adjusted']]],
  ] as const;
  for (const [file, views] of sheets) {
    const shots: string[] = [];
    for (const [, state, more] of views) {
      await page.setViewportSize({ width: 393, height: 852 });
      await open(page, 'c2', state, more);
      if (!/first-view|choices/.test(file)) await page.setViewportSize({ width: 393, height: await page.evaluate(() => document.documentElement.scrollHeight) });
      shots.push((await page.screenshot()).toString('base64'));
    }
    // Side by side, each at its own 393 px width.
    const sheet = await page.context().newPage();
    await sheet.setViewportSize({ width: 1323, height: 900 });
    await sheet.setContent(
      `<style>body{margin:0;padding:24px;background:#fff;color:#222;font:600 18px sans-serif}div{display:flex;gap:40px}p{margin:8px 0}img{display:block;width:393px;border:1px solid #ccc}</style><div>${shots
        .map((s, i) => `<section><p>${views[i][0]}</p><img src="data:image/png;base64,${s}"></section>`)
        .join('')}</div>`,
    );
    await sheet.locator('img').last().evaluate((img: HTMLImageElement) => img.decode());
    await sheet.screenshot({ path: join(out, `${file}.png`), fullPage: true });
    await sheet.close();
  }
});
