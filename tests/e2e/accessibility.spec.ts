// Milestone 7 accessibility checks (WCAG 2.2 AA), in every engine the suite runs in: axe on sheets,
// toasts and the Profile offline and install notes; a keyboard-only logging journey with visible
// focus; sheets that keep focus inside and return it; and reduced motion. The screens themselves, 320 px,
// 200% text and onboarding are covered in screens.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

const BASE = '/nutrition-app/';
const RICE = 'sr:169704';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function skipOnboarding(page: Page) {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function logRice(page: Page, meal = 'lunch') {
  await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=${meal}`);
  await page.getByRole('button', { name: /^Add (again )?to / }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
}

async function axe(page: Page, label: string) {
  // Contrast is checked on the settled screen. Under reduced motion toasts and sheets appear without a fade,
  // so a slow machine can never measure one half-transparent (seen in WebKit).
  if (!process.env.AXE_WITH_MOTION) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(250);
  // Colour contrast is only meaningful once toasts and sheets have finished fading in.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} (${n.failureSummary?.replace(/\s+/g, ' ')})`).join(', ')}`),
    label,
  ).toEqual([]);
}

/** The focused element shows a visible focus ring. */
async function expectVisibleFocus(page: Page, label: string) {
  const ring = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'nothing focused';
    // Some controls show focus on a wrapper (:has(:focus-visible)); check the element and its parents.
    for (let n: HTMLElement | null = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none')) return 'visible';
      if (n.tagName === 'MAIN' || n.tagName === 'DIALOG') break;
    }
    return `no ring on ${el.tagName} ${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 40)}`;
  });
  expect(ring, label).toBe('visible');
}

/** Presses Tab until the focused element matches, up to a limit. */
async function tabTo(page: Page, matches: (el: { name: string; role: string }) => boolean, limit = 40) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || a === document.body) return { name: '', role: 'body' };
      return { name: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(), role: a?.getAttribute('role') ?? a?.tagName.toLowerCase() ?? '' };
    });
    if (matches(el)) return el;
  }
  throw new Error('Not reached by Tab');
}

test.describe('accessibility', () => {
  test('sheets, toasts and the Profile data notes pass axe', async ({ page }) => {
    test.setTimeout(120_000);
    await skipOnboarding(page);
    await logRice(page);
    // Undo toast in search.
    await expect(page.getByRole('status').getByRole('button', { name: 'Undo' })).toBeVisible();
    await axe(page, 'search with an Undo toast');
    // Meal and date pickers.
    await page.getByRole('button', { name: /Lunch/ }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await axe(page, 'meal picker');
    await page.keyboard.press('Escape');
    // Entry edit sheet.
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: /Rice, brown/ }).click();
    await expect(page.getByRole('dialog', { name: 'Edit entry' })).toBeVisible();
    await axe(page, 'entry edit sheet');
    await page.keyboard.press('Escape');
    // Profile: offline, install and storage notes, and the restore and delete-all sheets.
    await page.goto(`${BASE}profile`);
    for (const dismiss of await page.getByRole('button', { name: /Dismiss/ }).all()) await dismiss.click();
    await expect(page.getByTestId('offline-note')).toBeVisible();
    await expect(page.getByTestId('storage-note')).toBeVisible();
    await axe(page, 'Profile data notes');
    await page.getByRole('button', { name: 'Delete all data' }).click();
    await expect(page.getByRole('dialog', { name: 'Delete all data?' })).toBeVisible();
    await axe(page, 'delete all sheet');
    await page.keyboard.press('Escape');
    await page.getByTestId('restore-file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await expect(page.getByRole('dialog', { name: "This file can't be restored" })).toBeVisible();
    await axe(page, 'restore refused sheet');
  });

  test('Today with everything open, its nutrient sheet and Manage meals pass axe, fit 320 px and 200% text, and keep 44 px targets', async ({ page }) => {
    await skipOnboarding(page);
    await logRice(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent('fndds:14110050')}?meal=lunch`); // no measured values
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    const fits = async (what: string) => {
      await axe(page, what);
      const small = await page.evaluate(() => {
        const root = document.querySelector('dialog[open]') ?? document.querySelector('main')!;
        return [...root.querySelectorAll('button, a')].flatMap((el) => {
          const own = el.getBoundingClientRect();
          // A control may be extended by its ::after, as the meal header is.
          const after = getComputedStyle(el, '::after');
          const height = Math.max(own.height, after.content === 'none' ? 0 : parseFloat(after.height) || 0);
          return own.width && height < 43.5 ? [`${el.getAttribute('aria-label') ?? el.textContent}: ${height}`] : [];
        });
      });
      expect(small, `${what}: targets`).toEqual([]);
      for (const [width, text] of [[320, '100%'], [393, '200%'], [393, '100%']] as const) {
        await page.setViewportSize({ width, height: 852 });
        await page.evaluate((size) => document.documentElement.style.setProperty('font-size', size, 'important'), text);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what} at ${width}px, ${text} text`).toBeLessThanOrEqual(0);
      }
    };
    await page.goto(BASE);
    await openMeals(page);
    await page.getByRole('button', { name: 'Additional nutrients' }).click();
    await fits('Today, everything open');
    await page.getByRole('button', { name: 'Choose nutrients' }).click();
    await fits('Additional nutrients sheet');
    await page.goto(`${BASE}meals`);
    await fits('Manage meals');
    await page.getByRole('button', { name: /^Edit Lunch/ }).click();
    await fits('Edit meal');
    await page.getByRole('button', { name: 'Delete meal' }).click();
    await fits('Delete meal confirmation');
  });

  test('the date controls on Today are 44 px targets that never overlap, also on small screens and with large text', async ({ page }) => {
    await skipOnboarding(page);
    for (const [width, text] of [[393, '100%'], [360, '100%'], [320, '100%'], [393, '150%'], [393, '200%'], [320, '200%']] as const) {
      await page.setViewportSize({ width, height: 852 });
      await page.evaluate((size) => document.documentElement.style.setProperty('font-size', size, 'important'), text);
      await page.waitForTimeout(100);
      const boxes = await Promise.all(
        ['Previous day', /choose a date$/, 'Next day', 'Profile', 'Calories details'].map((name) => page.getByRole('button', { name }).boundingBox()),
      );
      const what = `${width}px, ${text} text`;
      for (const b of boxes) {
        expect(Math.min(b!.width, b!.height), what).toBeGreaterThanOrEqual(43.5);
        expect(b!.x, what).toBeGreaterThanOrEqual(0);
        expect(b!.x + b!.width, what).toBeLessThanOrEqual(width);
      }
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b) => {
          const across = Math.min(a!.x + a!.width, b!.x + b!.width) - Math.max(a!.x, b!.x);
          const down = Math.min(a!.y + a!.height, b!.y + b!.height) - Math.max(a!.y, b!.y);
          expect(Math.min(across, down), `${what}: targets ${i} and later`).toBeLessThanOrEqual(0.5);
        }),
      );
    }
  });

  test('an error toast passes axe and is announced as an alert', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent(RICE)}?meal=lunch`);
    await expect(page.getByRole('button', { name: /^Add to / })).toBeEnabled();
    await page.evaluate(() => {
      IDBObjectStore.prototype.add = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
      IDBObjectStore.prototype.put = IDBObjectStore.prototype.add;
    });
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('alert').getByText(/Not saved/)).toBeVisible();
    await axe(page, 'error toast');
  });

  test('log a food with the keyboard alone, with visible focus at every stop', async ({ page }) => {
    await skipOnboarding(page);
    // Today: Log food.
    await tabTo(page, (el) => el.name === 'Log food');
    await expectVisibleFocus(page, 'Log food');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
    // Search: type, then Tab to the first result and open it.
    await page.getByRole('searchbox').focus();
    await page.keyboard.type('rice brown');
    await tabTo(page, (el) => /Rice, brown/.test(el.name));
    await expectVisibleFocus(page, 'search result');
    await page.keyboard.press('Enter');
    // Food details: Add with the keyboard. Wait for the screen to finish loading first: its heading
    // reads "Add to Lunch" too, so Tab must look for the button.
    await expect(page.getByRole('button', { name: /^Add to / })).toBeVisible();
    await tabTo(page, (el) => el.role === 'button' && /^Add to /.test(el.name));
    await expectVisibleFocus(page, 'Add');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^\d+ added$/)).toHaveText('1 added');
    // Done returns home with the food counted.
    await tabTo(page, (el) => el.name === 'Done');
    await expectVisibleFocus(page, 'Done');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Meals', exact: true }).getByText(/^\d+ kcal$/).first()).toBeVisible();
  });

  test('a sheet keeps focus inside, closes with Escape and returns focus to its opener', async ({ page }) => {
    await skipOnboarding(page);
    await logRice(page);
    await page.goto(BASE);
    await openMeals(page);
    const entry = page.getByRole('button', { name: /Rice, brown/ });
    await entry.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Edit entry' });
    await expect(sheet).toBeVisible();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => {
        const a = document.activeElement;
        // Focus may rest on the dialog itself or pass to the browser's own controls between cycles.
        return !a || a === document.body || Boolean(a.closest('dialog[open]'));
      });
      expect(inside, `Tab ${i + 1}`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(entry).toBeFocused();
  });

  test('with reduced motion, sheets and toasts do not animate', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipOnboarding(page);
    const durations = await page.evaluate(() => ['--motion-duration-fast', '--motion-duration-medium'].map((v) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v))));
    expect(durations).toEqual([0, 0]);
  });
});
