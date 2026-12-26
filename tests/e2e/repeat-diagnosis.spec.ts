// TEMPORARY: records what happens around the Repeat row, to find why it once did nothing in WebKit.
// Runs only in repeat-diagnosis.yml. Removed once the cause is known.
import { expect, test, type Page } from '@playwright/test';

const BASE = '/nutrition-app/';
test.skip(!process.env.REPEAT_DIAGNOSIS, 'only in repeat-diagnosis.yml');

const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
async function logFood(page: Page, id: string) {
  await page.goto(`${BASE}log-food/food/${encodeURIComponent(id)}?meal=lunch&date=${yesterday()}`);
  const add = page.getByRole('button', { name: /^Add (again )?to / });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
}

test('the Repeat row opens its review', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    const t0 = Date.now();
    const add = (...a: unknown[]) => log.push(`${Date.now() - t0} [y ${window.scrollY} h ${document.documentElement?.scrollHeight}] ${a.join(' ')}`);
    for (const k of ['popstate', 'mousedown', 'mouseup', 'click', 'pointercancel', 'scroll'])
      window.addEventListener(k, (e) => add(k, k === 'popstate' ? JSON.stringify(history.state) : `${(e as MouseEvent).clientX},${(e as MouseEvent).clientY} ${(e.target as HTMLElement).tagName} ${((e.target as HTMLElement).textContent ?? '').slice(0, 30)}`), true);
    const wrap = (o: object, k: string) => {
      const host = o as Record<string, (...a: unknown[]) => unknown>;
      const f = host[k];
      host[k] = function (this: unknown, ...a: unknown[]) {
        add(k, k === 'close' ? new Error().stack?.split('\n').slice(1, 6).join(' < ') : JSON.stringify(a));
        return f.apply(this, a);
      };
    };
    for (const k of ['pushState', 'replaceState', 'go', 'back']) wrap(History.prototype, k);
    wrap(window, 'scrollTo');
    for (const k of ['scrollIntoView', 'scrollIntoViewIfNeeded', 'focus']) if (k in HTMLElement.prototype) wrap(HTMLElement.prototype, k);
    window.addEventListener('input', (e) => add('input', (e.target as HTMLInputElement).value), true);
    let last = '';
    const frame = () => {
      const row = [...document.querySelectorAll('button')].find((b) => /Repeat Lunch from/.test(b.textContent ?? ''));
      const now = `${window.scrollY} row ${row ? Math.round(row.getBoundingClientRect().top) : '-'}`;
      if (now !== last) add('frame', now);
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    for (const k of ['showModal', 'close']) wrap(HTMLDialogElement.prototype, k);
  });
  if (process.env.REPEAT_DIAGNOSIS === 'before') {
    // As the app was: the browser restores the scroll itself.
    await page.addInitScript(() => Object.defineProperty(History.prototype, 'scrollRestoration', { get: () => 'auto', set: () => {} }));
  }
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await logFood(page, 'sr:169704');
  await logFood(page, 'sr:171477');
  await page.goto(`${BASE}log-food?meal=lunch`);
  await page.getByRole('searchbox').fill('egg whole raw');
  await page.getByRole('button', { name: /Egg, whole, raw/ }).first().click();
  await page.getByRole('button', { name: 'Add to Lunch' }).click();
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
  const open = await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).waitFor({ timeout: 6000 }).then(() => true, () => false);
  if (!open || process.env.REPEAT_DIAGNOSIS === 'show') throw new Error(`NOT OPEN\n${(await page.evaluate(() => (window as unknown as { __log: string[] }).__log)).join('\n')}`);
});
