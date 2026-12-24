// Nutrition details uses Today's bar colours and outcome wording, so being below a target never looks like a warning.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe('Nutrition details', () => {
  it('shows a day below its target, reached and above a limit as Today does', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, {
      nutrients: ['protein', 'carbs', 'fat', 'energy'],
      targets: { protein: { type: 'minimum', min: 140 }, carbs: { type: 'range', min: 250, max: 320 }, fat: { type: 'maximum', max: 1 }, energy: { type: 'minimum', min: 100 } },
    });
    await logFood(db, ctx, 'sr:171477', { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await renderApp(db, '/nutrition');
    const card = await screen.findByRole('region', { name: 'Your nutrients' });
    const tones = [...card.querySelectorAll('[data-testid="ruler-progress"]')].map((e) => e.getAttribute('class'));
    expect(tones).toEqual(['tone-calories', 'tone-default', 'tone-default', 'tone-default']);
    // The outcome is worded only once it is settled: nothing is said about protein or carbs, still below.
    expect(within(card).getByText('Target reached')).toBeTruthy();
    expect(within(card).getByText('Above limit')).toBeTruthy();
    expect(card.textContent).not.toMatch(/below|not reached|low|In range/i);
  });
});
