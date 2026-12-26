// Review screenshots for V2 milestone 2a (not a check): run with M2A_SCREENSHOTS=1. The real screens, each
// state coming from entries stored in the browser. Saved in docs/review/v2-m2a/.
import { expect, test, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

test.skip(!process.env.M2A_SCREENSHOTS, 'screenshots only on request');

const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const OUT = 'docs/review/v2-m2a';

const localDate = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function shot(page: Page, name: string, fullPage = true) {
  for (const b of await page.getByRole('status').getByRole('button', { name: 'Dismiss' }).all()) await b.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  if (fullPage) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 393, height: Math.max(852, height) });
    await page.waitForTimeout(200);
  }
  await page.screenshot({ path: `${OUT}/${name}.png`, animations: 'disabled' });
  await page.setViewportSize({ width: 393, height: 852 });
}

async function start(page: Page) {
  await page.goto(PREVIEW);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

test('an empty day and an incomplete day', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await shot(page, 'today-1-empty');

  // Paneer has no measured values, so the day is incomplete.
  await page.goto(`${PREVIEW}log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('status').getByText(/^Added /)).toBeVisible();
  await page.goto(`${PREVIEW}log-food/food/${encodeURIComponent('fndds:14110050')}?meal=lunch`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
  await page.goto(PREVIEW);
  await openMeals(page);
  await shot(page, 'today-2-incomplete');
});

test('Today, Nutrition details and Manage meals', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await page.goto(`${PREVIEW}profile`);
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(PREVIEW);
  await expect(page.getByRole('region', { name: 'Meals', exact: true }).getByText(/kcal$/).first()).toBeVisible();
  await shot(page, 'today-3-with-food');
  await openMeals(page);
  await page.getByRole('button', { name: 'Additional nutrients' }).click();
  await shot(page, 'today-4-everything-open');
  await page.getByRole('button', { name: 'Choose nutrients' }).click();
  await shot(page, 'today-5-choose-nutrients', false);
  await page.keyboard.press('Escape');
  await page.getByRole('region', { name: 'Breakfast', exact: true }).getByRole('button', { name: /·|g\)/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'All nutrients' }).click();
  await shot(page, 'today-6-food-details-and-edit', false);
  await page.keyboard.press('Escape');
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${PREVIEW}?date=${localDate(-1)}`);
  await expect(page.getByRole('button', { name: /^Log food for/ })).toBeVisible();
  await shot(page, 'today-7-past-day');
  await page.getByRole('button', { name: /choose a date$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Choose a date' }).getByRole('button', { name: /, today, Logged$/ })).toBeVisible();
  await shot(page, 'today-9-calendar', false);
  await page.keyboard.press('Escape');
  await page.goto(`${PREVIEW}nutrition?nutrient=magnesium`);
  await expect(page.getByRole('region', { name: 'Minerals' })).toBeVisible();
  await shot(page, 'nutrition-details-any-nutrient');
  await page.goto(`${PREVIEW}meals`);
  await expect(page.getByRole('heading', { level: 1, name: 'Your meals' })).toBeVisible();
  await shot(page, 'meals-1-list');
  await page.getByRole('button', { name: /^Edit Lunch/ }).click();
  await shot(page, 'meals-2-edit', false);
  await page.getByRole('button', { name: 'Delete meal' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete Lunch?' })).toBeVisible();
  await shot(page, 'meals-3-delete', false);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.goto(`${PREVIEW}profile`);
  await shot(page, 'profile');
  await page.getByText('Show calories', { exact: true }).click();
  await expect(page.getByRole('switch', { name: /Show calories/ })).not.toBeChecked();
  await page.goto(PREVIEW);
  await expect(page.getByText(/^\d+ foods?$/).first()).toBeVisible();
  await shot(page, 'today-8-calories-hidden');
});
