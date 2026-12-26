import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ICONS } from './iconData.ts';
import { ICON_NAMES, Icon } from './Icon.tsx';

afterEach(cleanup);
const svgDir = join(import.meta.dirname, '..', '..', 'assets', 'icons');

describe('Icon', () => {
  it('has the 18 icons of the Figma frames and the 5 approved meal icons', () => expect(ICON_NAMES).toHaveLength(23));

  for (const name of Object.keys(ICONS) as (keyof typeof ICONS)[]) {
    it(`${name} matches its Lucide SVG file`, () => {
      const file = readFileSync(join(svgDir, `${name}.svg`), 'utf8');
      const fromFile = [...file.matchAll(/<(path|circle|rect)\s([^>]*?)\s*\/>/g)].map(([, tag, attrs]) => [
        tag,
        Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
      ]);
      expect(ICONS[name]).toEqual(fromFile);
    });
  }

  it('is hidden from screen readers unless labelled', () => {
    const { container } = render(<Icon name="check" />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    cleanup();
    render(<Icon name="info" label="Information" />);
    expect(screen.getByRole('img', { name: 'Information' })).toBeTruthy();
  });
});
