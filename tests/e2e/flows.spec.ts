// Milestone 6 flows in a real browser, on the production build: logging sessions across Food details
// and reloads, Done back to the exact origin (approved decision 4), duplicates, Undo, Repeat, saved
// meal order and toast timing. Each test gets a fresh browser context, so a fresh on-device database.
import { expect, test, type Page } from '@playwright/test';
import { openMeals, sheetGone } from './today.ts';

const BASE = '/nutrition-app/';
const RICE = 'sr:169704';
const CHICKEN = 'sr:171477';
const EGG = 'sr:171287';
const AVOCADO = 'sr:171705';

const localDate = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function skipOnboarding(page: Page) {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** Logs a food through Food details at its default portion (outside any session). */
async function logFood(page: Page, id: string, meal: string, date = localDate()) {
  await page.goto(`${BASE}log-food/food/${encodeURIComponent(id)}?meal=${meal}&date=${date}`);
  const add = page.getByRole('button', { name: /^Add (again )?to / });
  await expect(add).toBeEnabled();
  await add.click();
  // Add returns to search once the entry is saved (a kept Undo toast from an earlier add may already show).
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
}

const mealCard = (page: Page, meal: string) => page.getByRole('region', { name: meal, exact: true });
const counter = (page: Page) => page.getByText(/^\d+ added$/);

test.describe('logging session', () => {
  test('counter and search survive Food details and a reload; Done returns to the Today meal with focus', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'dinner', localDate(-1));
    await page.goto(BASE);
    await openMeals(page);
    await mealCard(page, 'Dinner').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Add food to Dinner' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Done' })).toHaveCount(0);

    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await expect(counter(page)).toHaveText('1 added');
    await page.getByRole('searchbox').fill('chicken breast roasted');
    await page.getByRole('button', { name: /Chicken breast, skinless, roasted/ }).first().click();
    await page.getByRole('button', { name: 'Add to Dinner' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveValue('chicken breast roasted');
    await expect(counter(page)).toHaveText('2 added');
    await page.reload();
    await expect(counter(page)).toHaveText('2 added');
    await expect(page.getByRole('searchbox')).toHaveValue('chicken breast roasted');

    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    // Back at the Dinner meal: its add button has focus and is on screen. (Today brings the last
    // destination meal into view, so on a short phone screen the page can sit lower than before.)
    const add = page.getByRole('button', { name: 'Add food to Dinner' });
    await expect(add).toBeFocused();
    await expect(add).toBeInViewport();
    await openMeals(page);
    await expect(mealCard(page, 'Dinner').getByRole('button')).toHaveCount(7); // open or close, +, View all nutrients, two foods, Save meal, Repeat
  });

  test('Today reopens at the last destination when food went to another day (decision 4), and is unchanged when nothing was added', async ({ page }) => {
    test.skip(new Date().getDate() === 1, 'yesterday is in the previous month view');
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-3));
    await page.goto(BASE);
    await openMeals(page);
    // Nothing added: back to the same screen, same day.
    await page.getByRole('button', { name: 'Add food to Snacks' }).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/\/nutrition-app\/$/);
    // Food added to yesterday's dinner: Today opens on yesterday.
    await page.getByRole('button', { name: 'Add food to Lunch' }).click();
    await page.getByRole('button', { name: /^Meal/ }).click();
    await page.getByRole('dialog').getByText('Dinner', { exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('button', { name: /^Date/ }).click();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const spoken = `${y.toLocaleDateString('en-GB', { weekday: 'long' })} ${y.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${spoken}`) }).click();
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await expect(counter(page)).toHaveText('1 added');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page).toHaveURL(new RegExp(`/nutrition-app/\\?date=${localDate(-1)}`));
    await openMeals(page);
    await expect(mealCard(page, 'Dinner').getByText(/Rice, brown/)).toBeVisible();
  });

  test('Back from search keeps every addition and returns to Today', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await page.goto(BASE);
    await page.getByRole('button', { name: /Log food/ }).first().click();
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await expect(counter(page)).toHaveText('1 added');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await openMeals(page);
    await expect(page.getByRole('region', { name: 'Meals', exact: true }).getByRole('button', { name: /Rice, brown/ })).toBeVisible();
  });
});

test.describe('duplicates and Undo', () => {
  test('a rapid double tap on +, Add and Repeat creates one set of entries; adding again on purpose creates another', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await logFood(page, CHICKEN, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).dblclick();
    await expect(counter(page)).toHaveText('1 added');
    await page.getByRole('searchbox').fill('egg whole raw');
    await page.getByRole('button', { name: /Egg, whole, raw/ }).first().click();
    await page.getByRole('button', { name: 'Add to Lunch' }).dblclick();
    await expect(counter(page)).toHaveText('2 added');
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Already logged in Lunch.', { exact: false })).toHaveCount(0); // chicken is not in today's lunch yet
    await sheet.getByRole('button', { name: 'Repeat', exact: true }).dblclick();
    await expect(counter(page)).toHaveText('4 added');
    // On purpose, again: Already logged, and the action reads Add again.
    await expect(page.getByText(/Already logged in Lunch/).first()).toBeVisible();
    await page.getByRole('button', { name: /^Add Rice, brown.* again/ }).click();
    await expect(counter(page)).toHaveText('5 added');
    await page.goto(BASE);
    await openMeals(page);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ })).toHaveCount(3);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Chicken/ })).toHaveCount(1);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Egg, whole/ })).toHaveCount(1);
  });

  test('Undo of a repeat removes exactly its foods, even after Done; plain confirmations close after 10 s, Undo stays', async ({ page }) => {
    await page.clock.install();
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await logFood(page, CHICKEN, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('searchbox').fill('egg whole raw');
    await page.getByRole('button', { name: /Egg, whole, raw/ }).first().click();
    await page.getByRole('button', { name: 'Add to Lunch' }).click();
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(counter(page)).toHaveText('3 added');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.clock.fastForward(15_000);
    const undo = page.getByRole('status').getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible(); // an Undo toast stays until dismissed or replaced
    await undo.click();
    await expect(page.getByRole('status').getByText('Removed 2 foods')).toBeVisible();
    await page.mouse.move(0, 0); // a toast under the pointer waits (paused while hovered)
    await page.clock.fastForward(11_000);
    await expect(page.getByRole('status').getByText('Removed 2 foods')).toBeHidden();
    await page.goto(BASE);
    await openMeals(page);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Egg, whole/ })).toHaveCount(1);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown|Chicken/ })).toHaveCount(0);
  });
});

test.describe('saved meals and Repeat', () => {
  test('a saved meal logs in its saved order, and repeating it keeps that order (M6-1)', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}menu/meals/new`);
    await page.getByLabel('Meal name').fill('Order test');
    const foods: [string, RegExp][] = [
      ['avocado raw', /Avocados, raw/],
      ['chicken breast roasted', /Chicken breast, skinless, roasted/],
      ['egg whole raw', /Egg, whole, raw/],
      ['brown rice cooked', /Rice, brown, long-grain, cooked/],
    ];
    for (const [q, name] of foods) {
      await page.getByRole('button', { name: /Add food or recipe/ }).click();
      await page.getByRole('dialog').getByRole('searchbox').fill(q);
      await page.getByRole('dialog').getByRole('button', { name }).first().click();
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Order test', exact: true })).toBeVisible();
    await page.goto(`${BASE}log-food?meal=dinner&date=${localDate(-1)}`);
    await page.getByRole('radio', { name: 'My Menu' }).check();
    await page.getByRole('button', { name: 'Log Order test' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Add to Dinner/ }).click();
    await expect(counter(page)).toHaveText('4 added');
    const names = async (date: string) => {
      await sheetGone(page);
      await page.goto(`${BASE}${date ? `?date=${date}` : ''}`);
      await openMeals(page);
      const rows = mealCard(page, 'Dinner').getByRole('button', { name: /Avocados|Chicken|Egg|Rice/ });
      await expect(rows).toHaveCount(4);
      return rows.allTextContents();
    };
    const order = (await names(localDate(-1))).map((t) => t.split(/\s/)[0]);
    expect(order).toEqual(['AAvocados,', 'CChicken', 'EEgg,', 'RRice,']); // initial, then name
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByRole('status').getByText(/Repeated Dinner · 4 foods/)).toBeVisible();
    expect((await names('')).map((t) => t.split(/\s/)[0])).toEqual(order);
  });

  test('Repeat with calories hidden shows no calories', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, AVOCADO, 'snacks', localDate(-1));
    await page.goto(`${BASE}profile`);
    await page.getByText('Show calories', { exact: true }).click();
    await expect(page.getByRole('switch', { name: /Show calories/ })).not.toBeChecked();
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: /^Repeat Snacks from/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).not.toContainText(/kcal|calorie/i);
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByRole('status')).not.toContainText(/kcal/);
  });

  test('every flow but saved meals works with an empty My Menu (spec 10)', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, EGG, 'breakfast', localDate(-1));
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: /^Repeat Breakfast from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(mealCard(page, 'Breakfast').getByText(/^\d+ kcal$/).first()).toBeVisible();
    await openMeals(page);
    await expect(mealCard(page, 'Breakfast').getByText(/Egg, whole/)).toBeVisible();
    await page.getByRole('button', { name: 'Add food to Lunch' }).click();
    await page.getByRole('button', { name: /^Quick add Egg, whole/ }).click();
    await expect(counter(page)).toHaveText('1 added');
  });
});

test.describe('Today (V2 plan A7)', () => {
  test('one Back returns from a nutrient of one meal, with the meal still open', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch');
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: 'View all nutrients in Lunch' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Zinc details' }).click();
    await expect(page).toHaveURL(/\/nutrition\?nutrient=zinc/);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await sheetGone(page);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ })).toBeVisible();
  });

  // Safari's engine used to scroll the page by itself shortly after Back, in about a third of all returns, and a
  // tap in that moment was lost (the Repeat failure of 24 Dec). Several returns, so that it would show.
  test('the page never moves by itself after Back', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.evaluate(() => {
      const w = window as unknown as { __moved: number[] };
      w.__moved = [];
      window.addEventListener('popstate', () => (w.__moved = []), true);
      window.addEventListener('scroll', () => window.scrollY && w.__moved.push(window.scrollY));
    });
    for (let i = 0; i < 6; i++) {
      await page.getByRole('searchbox').fill('egg whole raw');
      await page.getByRole('button', { name: /^(Quick add )?Egg, whole, raw/ }).first().waitFor();
      await page.getByRole('button', { name: /Egg, whole, raw/ }).first().click();
      await page.getByRole('button', { name: /^Add (again )?to Lunch/ }).click(); // scrolls Food details down to reach it
      await page.getByRole('searchbox').fill('');
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => (window as unknown as { __moved: number[] }).__moved), `return ${i + 1}`).toEqual([]);
    }
    await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: /^(Repeat|Add again)$/ })).toBeVisible();
  });

  test('the Add button logs from every tab, and Done returns to that tab', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    for (const [path, heading] of [['menu', 'My Menu'], ['progress', 'Progress']] as const) {
      await page.goto(BASE);
      await page.goto(`${BASE}${path}`);
      await page.getByRole('button', { name: 'Log food', exact: true }).click();
      await page.getByRole('searchbox').fill('brown rice cooked');
      await page.getByRole('button', { name: /^(Quick add|Add) Rice, brown/ }).first().click();
      await expect(counter(page)).toHaveText('1 added');
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
  });
});

test.describe('new M6 states: layout and accessibility (preview sample)', () => {
  const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
  const check = async (page: Page, what: string) => {
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), what).toEqual([]);
    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${what} at ${width}px`).toBeLessThanOrEqual(0);
    }
  };

  test('counter and Done, Already logged, Repeat row and Repeat review pass axe with no overflow', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(`${PREVIEW}log-food?meal=dinner`);
    await page.getByRole('button', { name: /^Quick add / }).first().click();
    await expect(counter(page)).toHaveText('1 added');
    await check(page, 'search with counter and Already logged');
    await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
    await expect(page.getByRole('button', { name: /^(Repeat|Add again)$/ })).toBeEnabled();
    await check(page, 'Repeat review');
  });
});

test.describe('deleting a meal (V2 plan A11)', () => {
  test('asks first, then keeps past days, saved meals and repeating working once Undo is gone', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await logFood(page, CHICKEN, 'dinner', localDate(-1));
    // Save yesterday's lunch as a meal; it is tagged Lunch.
    await page.goto(`${BASE}?date=${localDate(-1)}`);
    await openMeals(page);
    const lunch = mealCard(page, 'Lunch');
    await lunch.getByRole('button', { name: 'Save meal' }).click();
    await page.getByLabel('Meal name').fill('Rice lunch');
    await page.getByRole('button', { name: /^Save/ }).click();
    await expect(page.getByRole('status').getByText(/Rice lunch/)).toBeVisible();
    await page.goto(`${BASE}?date=${localDate(-1)}`);
    await openMeals(page);
    const summary = page.getByRole('region', { name: 'Nutrition', exact: true });
    const before = { lunch: await lunch.getByRole('button', { name: /Rice, brown/ }).textContent(), summary: await summary.textContent() };

    await page.goto(`${BASE}meals`);
    await page.getByRole('button', { name: 'Edit Lunch' }).click();
    await page.getByRole('button', { name: 'Delete meal' }).click();
    const confirm = page.getByRole('dialog', { name: 'Delete Lunch?' });
    await expect(confirm).toBeVisible();
    // The phone's Back button closes the question only.
    await page.goBack();
    await expect(confirm).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Edit meal' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete meal' }).click();
    await confirm.getByRole('button', { name: 'Delete meal' }).click();
    await sheetGone(page);
    await expect(page).toHaveURL(/\/meals$/);
    await page.getByRole('status').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByRole('button', { name: 'Edit Lunch' })).toHaveCount(0);
    // Both sheets took their history steps with them: one Back leaves Manage meals.
    await page.goBack();
    await expect(page).toHaveURL(/\?date=/);

    // The past day has the same name, food, portion and totals.
    await page.goto(`${BASE}?date=${localDate(-1)}`);
    await openMeals(page);
    await expect(lunch.getByRole('button', { name: /Rice, brown/ })).toBeVisible();
    expect(await lunch.getByRole('button', { name: /Rice, brown/ }).textContent()).toBe(before.lunch);
    expect(await summary.textContent()).toBe(before.summary);
    // Today no longer has it, and the other meals still repeat.
    await page.goto(BASE);
    await expect(mealCard(page, 'Dinner')).toBeVisible();
    await expect(lunch).toHaveCount(0);
    await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByRole('status').getByText(/Repeated Dinner/)).toBeVisible();
    // The saved meal still logs, to a meal that exists.
    await sheetGone(page);
    await page.goto(`${BASE}log-food?meal=dinner`);
    await page.getByRole('radio', { name: 'My Menu' }).check();
    await page.getByRole('button', { name: 'Log Rice lunch' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Add to Dinner/ }).click();
    await expect(counter(page)).toHaveText('1 added');
  });

  test('choosing a meal while editing an entry keeps the edit open', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch');
    await page.goto(BASE);
    await openMeals(page);
    await mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ }).click();
    const edit = page.getByRole('dialog', { name: 'Edit entry' });
    await edit.getByRole('button', { name: /^Meal/ }).click();
    await page.getByRole('dialog').last().getByText('Dinner', { exact: true }).click();
    await page.waitForTimeout(300);
    await expect(edit).toBeVisible();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(mealCard(page, 'Dinner').getByText(/^[\d,]+ kcal$/).first()).toBeVisible();
  });
});

test.describe('Undo after a reload (M6 review, 19 Dec)', () => {
  test('the latest Undo comes back after a reload and removes exactly that action', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await logFood(page, CHICKEN, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await expect(counter(page)).toHaveText('1 added');
    await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^(Repeat|Add again)$/ }).click();
    await expect(counter(page)).toHaveText('3 added');
    await page.reload();
    await expect(counter(page)).toHaveText('3 added');
    const undo = page.getByRole('status').getByRole('button', { name: 'Undo' });
    await expect(page.getByRole('status').getByText(/^Repeated Lunch · 2 foods/)).toBeVisible();
    await undo.click();
    await expect(page.getByRole('status').getByText('Removed 2 foods')).toBeVisible();
    await expect(counter(page)).toHaveText('1 added');
    await page.goto(BASE);
    await openMeals(page);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ })).toHaveCount(1);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Chicken/ })).toHaveCount(0);
    // Used: a further reload offers no Undo.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  });

  test('a dismissed Undo does not come back after a reload', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await page.getByRole('status').getByRole('button', { name: 'Dismiss' }).click();
    await page.reload();
    await expect(counter(page)).toHaveText('1 added');
    await page.waitForTimeout(300);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  });
});

test.describe('Milestone 1 device review (22 Dec)', () => {
  const SHOTS = process.env.V2_SCREENSHOTS ? 'docs/review/v2-m1' : null;
  const shot = async (page: Page, name: string) => {
    if (!SHOTS || test.info().project.name !== 'chromium') return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
  };

  test('Progress: tapping Month shows the month, also from an earlier week, and Week goes back', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'dinner');
    await page.goto(`${BASE}progress`);
    const month = page.getByRole('radio', { name: 'Month' });
    const week = page.getByRole('radio', { name: 'Week' });
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    await month.click();
    await expect(month).toBeChecked();
    await expect(page.getByText(monthName, { exact: true })).toBeVisible();
    await shot(page, '17-progress-month');
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByText(monthName, { exact: true })).toHaveCount(0);
    await week.click();
    await expect(week).toBeChecked();
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(page).toHaveURL(/end=/);
    await month.click();
    await expect(month).toBeChecked();
    await expect(page).toHaveURL(/view=month/);
  });

  test('Food details shows the whole date, on narrow screens and with large text', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=breakfast&date=${localDate(-1)}`);
    const label = page.getByText(/^Yesterday, \d+ \w+$/);
    const whole = async (what: string) => {
      await expect(label, what).toBeVisible();
      expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth), what).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), what).toBeLessThanOrEqual(0);
    };
    for (const width of [320, 360, 393]) {
      await page.setViewportSize({ width, height: 852 });
      await whole(`${width}px`);
    }
    await label.scrollIntoViewIfNeeded();
    await shot(page, '18-food-details-yesterday');
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await whole('393px, 200% text');
  });

  test('Food details says why the values of paneer are unknown', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent('fndds:14110050')}?meal=lunch&date=${localDate()}`);
    const note = page.getByText(/^USDA has no measured values for paneer/);
    await expect(note).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await shot(page, '19-paneer-explained');
  });
});
