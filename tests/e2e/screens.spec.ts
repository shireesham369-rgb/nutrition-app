// Milestone 5 screens in a real browser: the main single-action flows on the production build, the
// preview-only sample data, calorie visibility, layout at narrow widths and large text, and axe.
// Each test gets a fresh browser context, so a fresh on-device database.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

const BASE = '/nutrition-app/';
const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const CHICKEN = 'sr:171477';
const RICE = 'sr:169704';

const localDate = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function skipOnboarding(page: Page, base = BASE) {
  await page.goto(base);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** Finishes onboarding with protein (target 140 g) and fiber followed. */
async function onboardWithProtein(page: Page) {
  await page.goto(BASE);
  await page.getByText('Build muscle', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Calories', exact: true }).click(); // deselect: protein and carbs remain
  await page.getByRole('button', { name: 'Carbs', exact: true }).click();
  await page.getByRole('button', { name: 'Fiber', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('radiogroup', { name: 'Protein target type' }).getByRole('radio', { name: 'Minimum' }).check();
  await page.getByLabel('At least').fill('140');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** Logs a food through Food details at its default portion. */
async function logFood(page: Page, id: string, meal: string, date = localDate(), base = BASE) {
  await page.goto(`${base}log-food/food/${encodeURIComponent(id)}?meal=${meal}&date=${date}`);
  const add = page.getByRole('button', { name: /^Add to / });
  await expect(add).toBeEnabled();
  await add.click();
  // Add returns to search once the entry is saved (a kept Undo toast from an earlier add may already show).
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
}

test.describe('first launch', () => {
  test('onboarding sets a typed target, and Today shows it', async ({ page }) => {
    await onboardWithProtein(page);
    await expect(page.getByText(/140 g/).first()).toBeVisible();
    await expect(page.getByText(/Log your first meal|Nothing recorded yet/).first()).toBeVisible();
  });

  test('Skip for now leaves Today useful with no priorities', async ({ page }) => {
    await skipOnboarding(page);
    await expect(page.getByRole('button', { name: 'Protein details' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Log food/ }).first()).toBeVisible();
  });
});

test.describe('logging', () => {
  test('log a food from Today, then see the totals', async ({ page }) => {
    await onboardWithProtein(page);
    await page.getByRole('button', { name: /Log food/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    await page.getByRole('searchbox').fill('chicken breast roasted');
    await page.getByRole('button', { name: /Chicken breast, skinless, roasted/ }).first().click();
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('status').getByText(/^Added Chicken breast/)).toBeVisible();
    await page.goto(BASE);
    await expect(page.getByRole('region', { name: 'Meals', exact: true }).getByText(/^[\d,]+ kcal$/).first()).toBeVisible();
    await expect(page.getByText(/You've reached \d+% of your protein target/)).toBeVisible();
  });

  test('log into a past date; future days cannot be chosen', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food?meal=dinner`);
    await page.getByRole('button', { name: /^Date/ }).click();
    const sheet = page.getByRole('dialog');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (tomorrow.getDate() !== 1) await expect(sheet.getByRole('button', { name: /future date/ }).first()).toBeDisabled();
    // The phone's Back button closes the sheet first and keeps the screen.
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();

    await logFood(page, RICE, 'dinner', localDate(-2));
    await page.goto(`${BASE}?date=${localDate(-2)}`);
    await openMeals(page);
    await expect(page.locator('main').getByText(/Rice, brown/)).toBeVisible();
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.locator('main').getByText(/Rice, brown/)).toHaveCount(0);
  });

  // Regression (M5 review): after picking a past date in Food details, Add saved the entry but left
  // Food details open on today's date with Add disabled.
  test('Food details: pick a past date, Add, and return to search on that date', async ({ page }) => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    test.skip(new Date().getDate() === 1, 'yesterday is in the previous month view');
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food?meal=lunch`);
    await page.getByRole('searchbox').fill('brown rice cooked');
    await page.getByRole('button', { name: /Rice, brown, long-grain, cooked/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Add to Lunch' })).toBeVisible();
    await page.getByRole('button', { name: /^Date/ }).click();
    const spoken = `${yesterday.toLocaleDateString('en-GB', { weekday: 'long' })} ${yesterday.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${spoken}`) }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByText(/after adding/)).toHaveCount(0); // no priorities: no preview card
    await expect(page.getByRole('button', { name: /^Date/ })).not.toHaveText(/Today/);
    await page.getByRole('button', { name: 'Add to Lunch' }).click();
    await expect(page.getByRole('status').getByText(/^Added Rice, brown/)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Date/ })).not.toHaveText(/Today/);
    // Back from search returns to where search was opened, not to Food details.
    await page.goto(`${BASE}?date=${localDate(-1)}`);
    await openMeals(page);
    await expect(page.locator('main').getByText(/Rice, brown/)).toBeVisible();
  });

  test('a future date in a link falls back to today', async ({ page }) => {
    await onboardWithProtein(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=lunch&date=${localDate(3)}`);
    await expect(page.getByText(/Today after adding/)).toBeVisible();
  });

  test('edit an entry, delete it, then Undo brings it back', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch');
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: /Rice, brown/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Edit entry' });
    await sheet.getByRole('button', { name: /Increase/ }).click();
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/2 cups?|2 × 1 cup/).first()).toBeVisible();

    await page.getByRole('button', { name: /Rice, brown/ }).click();
    await page.getByRole('dialog', { name: 'Edit entry' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(0);
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toBeVisible();
  });

  test('a custom food with blank values gives "at least" totals, never 0', async ({ page }) => {
    await onboardWithProtein(page);
    await page.goto(`${BASE}menu/custom/new?log=1&meal=snacks`);
    await page.getByLabel('Name').fill('Corner shop flapjack');
    await page.getByLabel('One serving is').fill('1 bar');
    await page.getByLabel(/^Protein/).fill('6');
    await page.getByRole('button', { name: 'Save and log' }).click();
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('status').getByText(/^Added Corner shop flapjack/)).toBeVisible();
    await logFood(page, RICE, 'lunch');
    await page.goto(BASE);
    await expect(page.getByText(/at least/i).first()).toBeVisible();
    await expect(page.getByText(/Unknown for 1 food/i).first()).toBeVisible();
  });

  test('a saved meal logs into a meal its tags do not name', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}menu/meals/new`);
    await page.getByLabel('Meal name').fill('Rice bowl');
    await page.getByRole('button', { name: 'Breakfast' }).click(); // tag: breakfast only
    await page.getByRole('button', { name: /Add food or recipe/ }).click();
    await page.getByRole('dialog').getByRole('searchbox').fill('brown rice cooked');
    await page.getByRole('dialog').getByRole('button', { name: /Rice, brown, long-grain, cooked/ }).first().click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Rice bowl', exact: true })).toBeVisible();

    await page.goto(`${BASE}log-food?meal=dinner`);
    await page.getByRole('radio', { name: 'My Menu' }).check();
    await page.getByRole('button', { name: /Rice bowl/ }).first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: /^Add/ }).click();
    await expect(page.getByRole('status').getByText(/Rice bowl/)).toBeVisible();
    await expect(sheet).toBeHidden();
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.getByRole('region', { name: /Dinner/ }).getByText(/Rice, brown/)).toBeVisible();
  });

  test('a recipe is saved with its servings and shown as estimated', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}menu/recipes/new`);
    await page.getByLabel('Recipe name').fill('Chicken rice');
    await page.getByRole('button', { name: /Add ingredient/ }).click();
    await page.getByRole('dialog').getByRole('searchbox').fill('chicken breast roasted');
    await page.getByRole('dialog').getByRole('button', { name: /Chicken breast, skinless, roasted/ }).first().click();
    await page.getByLabel('Servings it makes').fill('2');
    await expect(page.getByText(/Per serving · Estimated/)).toBeVisible();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status').getByText('Saved Chicken rice to My Menu')).toBeVisible();
    await page.goto(`${BASE}menu?tab=recipes`);
    await expect(page.getByText('Chicken rice')).toBeVisible();
  });
});

test.describe('Progress', () => {
  test('no logged days: an explanation, no averages', async ({ page }) => {
    await onboardWithProtein(page);
    await page.goto(`${BASE}progress`);
    await expect(page.getByText(/Patterns appear here once food is logged/)).toBeVisible();
    await expect(page.getByText(/average logged intake/)).toHaveCount(0);
  });

  test('two logged days: values are listed, no chart, averages over logged days only', async ({ page }) => {
    await onboardWithProtein(page);
    await logFood(page, CHICKEN, 'lunch', localDate(0));
    await logFood(page, CHICKEN, 'lunch', localDate(-3));
    await page.goto(`${BASE}progress`);
    await expect(page.getByText(/average logged intake/)).toBeVisible();
    await expect(page.getByText(/Across the 2 days with entries/)).toBeVisible();
    await expect(page.getByRole('figure')).toHaveCount(0);
  });

  test('five logged days (preview sample): the chart appears', async ({ page }) => {
    await skipOnboarding(page, PREVIEW);
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(`${PREVIEW}progress`);
    await expect(page.getByText('5 of 7 days have entries')).toBeVisible();
    await expect(page.getByRole('figure')).toBeVisible();
  });
});

test.describe('preview sample data', () => {
  test('is offered only in previews, and never touches the production database', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch');
    await page.goto(`${BASE}profile`);
    await expect(page.getByRole('heading', { name: 'Data on this device' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load sample data' })).toHaveCount(0);

    await skipOnboarding(page, PREVIEW);
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    // Loading again asks first, because the preview now has data.
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('dialog', { name: "Replace this preview's data?" })).toBeVisible();

    const counts = await page.evaluate(async () => {
      const count = (name: string) =>
        new Promise<number>((resolve, reject) => {
          const req = indexedDB.open(name);
          req.onsuccess = () => {
            const tx = req.result.transaction('entries', 'readonly');
            const c = tx.objectStore('entries').count();
            c.onsuccess = () => {
              resolve(c.result);
              req.result.close();
            };
          };
          req.onerror = () => reject(req.error);
        });
      return { production: await count('nutrition-app'), preview: await count('nutrition-app-preview-pr-1') };
    });
    expect(counts.production).toBe(1);
    expect(counts.preview).toBeGreaterThan(20);
  });
});

test.describe('calorie visibility off', () => {
  test('hides calories on every screen', async ({ page }) => {
    test.setTimeout(60_000);
    await skipOnboarding(page, PREVIEW);
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText(/kcal/).first()).toBeVisible();
    await page.goto(`${PREVIEW}profile`);
    await page.getByText('Show calories', { exact: true }).click();
    await expect(page.getByRole('switch', { name: /Show calories/ })).not.toBeChecked();
    for (const path of ['', 'meals', 'nutrition', 'log-food', `log-food/food/${encodeURIComponent(RICE)}`, 'menu', 'progress', 'progress?view=month']) {
      await page.goto(`${PREVIEW}${path}`);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(300);
      const text = await page.locator('body').innerText();
      expect(text, path).not.toMatch(/kcal|calorie/i);
    }
  });
});

test.describe('export and restore', () => {
  test('a downloaded backup restores after a preview and confirmation', async ({ page }) => {
    await skipOnboarding(page);
    await logFood(page, RICE, 'lunch');
    await page.goto(`${BASE}profile`);
    // No save dialog in headless Chromium: the backup downloads, and is not recorded as saved.
    await page.evaluate(() => {
      delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export backup' }).click();
    const file = await (await download).path();
    await expect(page.getByText(/Download started/)).toBeVisible();
    await expect(page.getByText('No backup saved yet.')).toBeVisible();

    // Change the data, then restore the backup.
    await logFood(page, CHICKEN, 'dinner');
    await page.goto(`${BASE}profile`);
    await page.getByTestId('restore-file').setInputFiles(file);
    const sheet = page.getByRole('dialog', { name: 'Replace all data with this backup?' });
    await expect(sheet.getByText(/1 entry/)).toBeVisible();
    await sheet.getByRole('button', { name: 'Replace all data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.locator('main').getByText(/Rice, brown/)).toBeVisible();
    await expect(page.getByText(/Chicken breast/)).toHaveCount(0);
  });

  test('a file that is not a backup is refused and nothing changes', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}profile`);
    await page.getByTestId('restore-file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await expect(page.getByRole('dialog', { name: "This file can't be restored" })).toBeVisible();
  });
});

const SCREENS = ['', 'meals', 'nutrition', 'log-food', `log-food/food/${encodeURIComponent(CHICKEN)}`, 'menu', 'menu/meals/new', 'menu/recipes/new', 'menu/custom/new', 'menu/archived', 'progress', 'progress?view=month', 'profile'];

test.describe('layout and accessibility (preview sample)', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboarding(page, PREVIEW);
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Load sample data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  });

  test('no horizontal overflow at 320, 360, 393 and 430 px, or at 200% text', async ({ page }) => {
    test.setTimeout(180_000);
    for (const width of [320, 360, 393, 430]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of SCREENS) {
        await page.goto(`${PREVIEW}${path}`);
        await expect(page.locator('main')).toBeVisible();
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
      }
    }
    await page.setViewportSize({ width: 393, height: 800 });
    for (const path of SCREENS) {
      await page.goto(`${PREVIEW}${path}`);
      await expect(page.locator('main')).toBeVisible();
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} at 200% text`).toBeLessThanOrEqual(0);
    }
  });

  test('axe finds no violations on any screen', async ({ page }) => {
    test.setTimeout(120_000);
    for (const path of SCREENS) {
      await page.goto(`${PREVIEW}${path}`);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(300);
      // The whole page at once: a row partly scrolled under the tab bar would be measured as a smaller target.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 393, height: Math.max(852, height) });
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
        path,
      ).toEqual([]);
      await page.setViewportSize({ width: 393, height: 852 });
    }
  });
});

test('axe finds no violations in onboarding', async ({ page }) => {
  await page.goto(BASE);
  for (let step = 0; step < 4; step++) {
    await expect(page.locator('main')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => v.id), `step ${step + 1}`).toEqual([]);
    if (step < 3) await page.getByRole('button', { name: 'Continue' }).click();
  }
});
