// Today's calendar (26 Dec 2026), in every browser engine: a popover right below the date, over the page, and a
// bottom sheet where a small screen or large text leaves too little room.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sheetGone } from './today.ts';

const BASE = '/nutrition-app/';
const RICE = 'sr:169704';

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
};
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const spoken = (d: Date) => `${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;

const trigger = (page: Page) => page.getByRole('button', { name: /choose a date$/ });
const popover = (page: Page) => page.getByRole('dialog', { name: 'Choose a date' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Date' });

async function start(page: Page) {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function textSize(page: Page, size: string) {
  await page.evaluate((s) => document.documentElement.style.setProperty('font-size', s, 'important'), size);
  await page.waitForTimeout(100);
}

/** Every control at least 44 px, inside the screen, and none over another. */
async function targets(page: Page, dialog: ReturnType<typeof popover>, what: string) {
  const width = page.viewportSize()!.width;
  const boxes = await dialog.getByRole('button').evaluateAll((all) => all.map((b) => ({ name: b.getAttribute('aria-label') ?? b.textContent, box: b.getBoundingClientRect().toJSON() as DOMRect })));
  expect(boxes.length).toBeGreaterThan(28);
  for (const { name, box } of boxes) {
    expect(Math.min(box.width, box.height), `${what}: ${name}`).toBeGreaterThanOrEqual(43.5);
    expect(box.left, `${what}: ${name}`).toBeGreaterThanOrEqual(0);
    expect(box.right, `${what}: ${name}`).toBeLessThanOrEqual(width);
  }
  const over = boxes.flatMap((a, i) =>
    boxes.slice(i + 1).flatMap((b) => {
      const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      return Math.min(across, down) > 0.5 ? [`${a.name} / ${b.name}`] : [];
    }),
  );
  expect(over, `${what}: overlapping targets`).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what}: sideways scroll`).toBeLessThanOrEqual(0);
}

test('opens right below the date, over the page, and fits common phones and 150% text in every month', async ({ page }) => {
  await start(page);
  await page.goto(`${BASE}?date=${key(day(-1))}`);
  for (const [width, height, text] of [[393, 852, '100%'], [360, 640, '100%'], [375, 667, '100%'], [430, 932, '100%'], [393, 852, '150%']] as const) {
    const what = `${width}x${height}, ${text} text`;
    await page.setViewportSize({ width, height });
    await textSize(page, text);
    const meals = page.getByRole('region', { name: 'Meals', exact: true });
    const before = await meals.boundingBox();
    await trigger(page).click();
    await expect(popover(page), what).toBeVisible();
    await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true');
    expect((await meals.boundingBox())!.y, `${what}: the page stays in place`).toBeCloseTo(before!.y, 0);
    const [date, panel] = [(await trigger(page).boundingBox())!, (await popover(page).boundingBox())!];
    expect(panel.y - (date.y + date.height), `${what}: close to the date`).toBeGreaterThanOrEqual(-0.5);
    expect(panel.y - (date.y + date.height), `${what}: close to the date`).toBeLessThanOrEqual(8);
    await targets(page, popover(page), what);
    // A year of months has four, five and six week rows.
    for (let i = 0; i < 12; i++) {
      const box = (await popover(page).boundingBox())!;
      expect(box.y + box.height, `${what}: month ${i}`).toBeLessThanOrEqual(height);
      await popover(page).getByRole('button', { name: 'Previous month' }).click();
    }
    await page.keyboard.press('Escape');
    await expect(popover(page)).toHaveCount(0);
    await sheetGone(page);
  }
});

test('is a bottom sheet on a narrow phone, in a low window and with 200% text', async ({ page }) => {
  await start(page);
  await page.goto(`${BASE}?date=${key(day(-1))}`);
  for (const [width, height, text] of [[320, 694, '100%'], [740, 360, '100%'], [393, 852, '200%'], [320, 694, '200%']] as const) {
    const what = `${width}x${height}, ${text} text`;
    await page.setViewportSize({ width, height });
    await textSize(page, text);
    await trigger(page).click();
    await expect(sheet(page), what).toBeVisible();
    await expect(popover(page)).toHaveCount(0);
    await targets(page, sheet(page), what);
    await expect(sheet(page).getByRole('button', { name: 'Go to today' })).toBeAttached();
    await page.keyboard.press('Escape');
    await sheetGone(page);
  }
});

test('a chosen day updates nutrition, meals and the address; Go to today comes back', async ({ page }) => {
  await start(page);
  await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=lunch&date=${key(day(-2))}`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
  await page.goto(BASE);
  const lunch = page.getByRole('region', { name: 'Lunch', exact: true });
  await expect(lunch.getByText('Nothing logged yet')).toBeVisible();

  await trigger(page).click();
  if (day(-2).getMonth() !== day(0).getMonth()) await popover(page).getByRole('button', { name: 'Previous month' }).click();
  await popover(page).getByRole('button', { name: `${spoken(day(-2))}, Logged` }).click();
  await expect(popover(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`date=${key(day(-2))}$`));
  await expect(lunch.getByText(/^\d+ kcal$/).first()).toBeVisible();
  await expect(trigger(page)).toBeFocused();
  await sheetGone(page);

  await trigger(page).click();
  await popover(page).getByRole('button', { name: 'Go to today' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(lunch.getByText('Nothing logged yet')).toBeVisible();
  await expect(page).not.toHaveURL(/date=/);
});

test('closes on Escape, the date again, Back and a tap outside, which opens nothing underneath', async ({ page }) => {
  await start(page);
  const open = async () => {
    await sheetGone(page);
    await trigger(page).click();
    await expect(popover(page)).toBeVisible();
  };
  const isClosed = async () => {
    await expect(popover(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(trigger(page)).toBeFocused();
  };
  await open();
  await page.keyboard.press('Escape');
  await isClosed();
  await open();
  await trigger(page).click();
  await isClosed();
  await open();
  await page.goBack();
  await isClosed();
  await open();
  const add = (await page.getByRole('button', { name: 'Add food to Snacks' }).boundingBox())!;
  await page.mouse.click(add.x + add.width / 2, add.y + add.height / 2);
  await isClosed();
  await sheetGone(page);
  // The arrows still work while it is open.
  await open();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Yesterday' })).toBeVisible();
  await expect(popover(page)).toHaveCount(0);
  await sheetGone(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Yesterday' })).toBeVisible();
  // So does Profile, and one Back returns.
  await trigger(page).click();
  await page.getByRole('button', { name: 'Profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Yesterday' })).toBeVisible();
  await expect(popover(page)).toHaveCount(0);
});

test('works with the keyboard alone and passes axe', async ({ page }) => {
  await start(page);
  await page.goto(`${BASE}?date=${key(day(-1))}`);
  await trigger(page).focus();
  await page.keyboard.press('Enter');
  await expect(popover(page).getByRole('button', { name: new RegExp(`^${spoken(day(-1))}`) })).toBeFocused();
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  // Back to this month with Next month, which then switches off: focus stays in the calendar.
  await popover(page).getByRole('button', { name: 'Previous month' }).press('Enter');
  if (day(-1).getMonth() !== day(0).getMonth()) await popover(page).getByRole('button', { name: 'Next month' }).press('Enter');
  await popover(page).getByRole('button', { name: 'Next month' }).press('Enter');
  await expect(popover(page).getByRole('button', { name: 'Next month' })).toBeDisabled();
  await expect(popover(page).getByRole('button', { name: 'Previous month' })).toBeFocused();
  await popover(page).getByRole('button', { name: 'Go to today' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(trigger(page)).toBeFocused();
});
