import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DayLegend } from './DayLegend.tsx';

afterEach(cleanup);

describe('DayLegend', () => {
  it('names every mark in words', () => {
    render(<DayLegend items={['logged', 'no-entries', 'partial', 'unknown']} />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Logged', 'No entries', 'At least (some foods unknown)', '?Unknown']);
  });
});
