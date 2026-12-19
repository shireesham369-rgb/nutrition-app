import { describe, expect, it } from 'vitest';
import { appManifest, tokenValue } from './pwa.ts';

describe('appManifest', () => {
  it('installs production at its base, with token colours', () => {
    const m = appManifest('/nutrition-app/');
    expect(m).toMatchObject({ id: '/nutrition-app/', start_url: '/nutrition-app/', scope: '/nutrition-app/', display: 'standalone', name: 'Nutrition app', short_name: 'Nutrition' });
    expect(m.theme_color).toBe(tokenValue('--surface-hero'));
    expect(m.background_color).toBe(tokenValue('--surface-page'));
    expect(m.icons.map((i) => i.purpose)).toEqual(['any', 'any', 'maskable']);
  });
  it('a preview is a separate app with its own id and name', () => {
    const m = appManifest('/nutrition-app/pr-preview/pr-8/');
    expect(m).toMatchObject({ id: '/nutrition-app/pr-preview/pr-8/', scope: '/nutrition-app/pr-preview/pr-8/', name: 'Nutrition app (PR 8)' });
  });
});
