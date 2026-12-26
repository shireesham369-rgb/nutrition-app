// Milestone 6 flows in a real browser, on the production build: logging sessions across Food details
// and reloads, Done back to the exact origin (approved decision 4), duplicates, Undo, Repeat, saved
// meal order and toast timing. Each test gets a fresh browser context, so a fresh on-device database.
import { expect, test, type Page } from '@playwright/test';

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
  test('counter and search survive Food details and a reload; Done returns to the Log meal with focus', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'dinner', localDate(-1));
    await page.goto(`${BASE}log`);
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
    await expect(page.getByRole('heading', { level: 1, name: 'Log' })).toBeVisible();
    await expect(mealCard(page, 'Dinner').getByRole('button')).toHaveCount(4); // header +, two foods, Save as meal
    // Back at the Dinner meal: its add button has focus and is on screen. (Log brings the last
    // destination meal into view, so on a short phone screen the page can sit lower than before.)
    const add = page.getByRole('button', { name: 'Add food to Dinner' });
    await expect(add).toBeFocused();
    await expect(add).toBeInViewport();
  });

  test('Log reopens at the last destination when food went to another day (decision 4), and is unchanged when nothing was added', async ({ page }) => {
    test.skip(new Date().getDate() === 1, 'yesterday is in the previous month view');
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-3));
    await page.goto(`${BASE}log`);
    // Nothing added: back to the same Log, same day.
    await page.getByRole('button', { name: 'Add food to Snacks' }).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/\/log$/);
    // Food added to yesterday's dinner: Log opens on yesterday.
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
    await expect(page).toHaveURL(new RegExp(`/log\\?date=${localDate(-1)}`));
    await expect(mealCard(page, 'Dinner').getByText(/Rice, brown/)).toBeVisible();
  });

  test('Back from search keeps every addition and returns to Home', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch', localDate(-1));
    await page.goto(BASE);
    await page.getByRole('button', { name: /Log food/ }).first().click();
    await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
    await expect(counter(page)).toHaveText('1 added');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('1 food logged')).toBeVisible();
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
    await page.goto(`${BASE}log`);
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
    await page.goto(`${BASE}log`);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Egg, whole/ })).toHaveCount(1);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown|Chicken/ })).toHaveCount(0);
  });
});

test.describe('missed taps and double logging', () => {
  /** Taps a control without pause for as long as it is on screen, including after the save and before it goes. */
  const tapUntilGone = (page: Page, name: RegExp) =>
    page.evaluate(
      async ([source]) => {
        const label = new RegExp(source);
        const button = [...document.querySelectorAll<HTMLButtonElement>('button')].filter((b) => label.test(b.textContent ?? '')).at(-1)!;
        let taps = 0;
        const end = performance.now() + 5000;
        while (button.isConnected && performance.now() < end) {
          button.click();
          taps++;
          await new Promise((r) => {
            const c = new MessageChannel();
            c.port1.onmessage = r;
            c.port2.postMessage(0);
          });
        }
        return button.isConnected ? 0 : taps;
      },
      [name.source],
    );
  /** Every nutrient value on Nutrition details for a day, calories included. */
  const totals = async (page: Page, date: string) => {
    await page.goto(`${BASE}nutrition?date=${date}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(/\d+ kcal/);
    return (await page.getByRole('main').innerText()).match(/[\d,.]+ (kcal|g|mg|mcg)\b/g);
  };

  test('taps without pause on Add and Repeat log each food once, and the day adds up to one of each', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=lunch&date=${localDate(-1)}`);
    await expect(page.getByRole('button', { name: 'Add to Lunch' })).toBeEnabled();
    expect(await tapUntilGone(page, /^Add to Lunch$/)).toBeGreaterThan(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    await logFood(page, CHICKEN, 'lunch', localDate(-1));

    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true })).toBeEnabled();
    expect(await tapUntilGone(page, /^Repeat$/)).toBeGreaterThan(1);
    await expect(counter(page)).toHaveText('2 added');
    for (const date of [localDate(-1), localDate()]) {
      await page.goto(`${BASE}log?date=${date}`);
      await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ })).toHaveCount(1);
      await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Chicken/ })).toHaveCount(1);
    }
    const today = await totals(page, localDate());
    expect(today?.length).toBeGreaterThan(3);
    expect(today).toEqual(await totals(page, localDate(-1)));
  });

  test('coming back to search, the page never moves under a finger, so the first tap on Repeat opens it', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 500 }); // short, so that search scrolls
    await skipOnboarding(page);
    for (const id of [RICE, CHICKEN, EGG, AVOCADO]) await logFood(page, id, 'lunch', localDate(-1));
    await page.goto(`${BASE}log-food?meal=lunch`);
    const row = page.getByRole('button', { name: /^Repeat Lunch from/ });
    await expect(row).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 60));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(60);
    await page.getByRole('button', { name: /^Avocados/ }).first().click();
    await expect(page.getByRole('button', { name: /^Add to Lunch/ })).toBeEnabled();
    expect(await page.evaluate(() => window.history.scrollRestoration)).toBe('manual');
    await page.evaluate(() => {
      const w = window as unknown as { moved: number };
      w.moved = 0;
      window.addEventListener('pointerdown', () => window.addEventListener('scroll', () => w.moved++), { once: true, capture: true });
    });
    await page.goBack();
    // Pressed as soon as the row is there, held as a finger is, then let go.
    await row.waitFor();
    const box = (await row.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700); // longer than the app or the browser takes to restore the scroll
    await page.mouse.up();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBe(0);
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
      await page.goto(`${BASE}log${date ? `?date=${date}` : ''}`);
      const rows = mealCard(page, 'Dinner').getByRole('button', { name: /Avocados|Chicken|Egg|Rice/ });
      await expect(rows).toHaveCount(4);
      return rows.allTextContents();
    };
    const order = (await names(localDate(-1))).map((t) => t.split(/\s/)[0]);
    expect(order).toEqual(['AAvocados,', 'CChicken', 'EEgg,', 'RRice,']); // initial, then name
    await page.goto(`${BASE}log`);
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
    await page.goto(`${BASE}log`);
    await page.getByRole('button', { name: /^Repeat Snacks from/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).not.toContainText(/kcal|calorie/i);
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByRole('status')).not.toContainText(/kcal/);
  });

  test('every flow but saved meals works with an empty My Menu (spec 10)', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, EGG, 'breakfast', localDate(-1));
    await page.goto(`${BASE}log`);
    await page.getByRole('button', { name: /^Repeat Breakfast from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(mealCard(page, 'Breakfast').getByText(/Egg, whole/)).toBeVisible();
    await page.getByRole('button', { name: 'Add food to Lunch' }).click();
    await page.getByRole('button', { name: /^Quick add Egg, whole/ }).click();
    await expect(counter(page)).toHaveText('1 added');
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
    await page.goto(`${BASE}log`);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Rice, brown/ })).toHaveCount(1);
    await expect(mealCard(page, 'Lunch').getByRole('button', { name: /Chicken/ })).toHaveCount(0);
    // Used: a further reload offers no Undo.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Log' })).toBeVisible();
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
