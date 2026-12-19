import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { TrendChart, type TrendDay } from './TrendChart.tsx';

afterEach(cleanup);

const days: TrendDay[] = [
  { date: '2026-12-14', label: 'M', state: 'complete', value: 120, spoken: 'Monday 14 December: 120 g' },
  { date: '2026-12-15', label: 'T', state: 'partial', value: 80, spoken: 'Tuesday 15 December: at least 80 g, unknown for 1 food' },
  { date: '2026-12-16', label: 'W', state: 'unknown', value: null, spoken: 'Wednesday 16 December: unknown' },
  { date: '2026-12-17', label: 'T', state: 'no-entries', value: null, spoken: 'Thursday 17 December: no entries' },
];

describe('TrendChart', () => {
  it('draws only known values as bars: unknown and no-entries days are never a zero bar', () => {
    const { container } = render(<TrendChart summary="Protein each day" days={days} goal={{ type: 'target', value: 140 }} />);
    const bars = container.querySelectorAll('svg rect');
    expect(bars).toHaveLength(2);
    expect(bars[1].getAttribute('class')).toMatch(/partial/);
    expect(container.querySelectorAll('svg line')).toHaveLength(1);
  });

  it('reads every day in words, with the summary as its caption', () => {
    render(<TrendChart summary="Protein each day" days={days} />);
    expect(screen.getByRole('figure', { name: 'Protein each day' })).toBeTruthy();
    expect(screen.getByText('Tuesday 15 December: at least 80 g, unknown for 1 food')).toBeTruthy();
    expect(screen.getByText('Thursday 17 December: no entries')).toBeTruthy();
  });

  it('a range shows a band between two lines; a limit line is dashed', () => {
    const { container, rerender } = render(<TrendChart summary="Carbs" days={days} goal={{ type: 'range', min: 250, max: 320 }} />);
    expect(container.querySelectorAll('svg line')).toHaveLength(2);
    rerender(<TrendChart summary="Fat" days={days} goal={{ type: 'limit', value: 80 }} />);
    expect(container.querySelector('svg line')?.getAttribute('class')).toMatch(/limit/);
  });
});
