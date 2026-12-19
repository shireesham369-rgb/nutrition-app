import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MonthCalendar, type CalendarDay } from './MonthCalendar.tsx';

afterEach(cleanup);

const day = (d: number, logged: boolean, future = false): CalendarDay => ({ date: `2026-12-${String(d).padStart(2, '0')}`, label: String(d), fullDate: `${d} December`, logged, future });

describe('MonthCalendar', () => {
  it('shows each day as Logged or No entries in words', () => {
    render(<MonthCalendar label="December 2026" days={[day(1, true), day(2, false)]} firstWeekday={1} />);
    expect(screen.getByRole('group', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '1 December, Logged' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '2 December, No entries' })).toBeTruthy();
  });

  it('as a record, days still to come are blank: neither Logged nor No entries', () => {
    render(<MonthCalendar label="December 2026" days={[day(18, true), day(19, false, true)]} firstWeekday={4} />);
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.queryByText('19')).toBeNull();
  });

  it('as a date picker, future days cannot be chosen', () => {
    const onSelect = vi.fn();
    render(<MonthCalendar label="December 2026" days={[day(18, false), day(19, false, true)]} firstWeekday={4} selected="2026-12-18" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /^18 December/ }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-18');
    expect((screen.getByRole('button', { name: /19 December, future date/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
