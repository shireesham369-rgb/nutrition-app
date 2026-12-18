import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DayCell } from './DayCell.tsx';

afterEach(cleanup);

describe('DayCell', () => {
  it('says Logged or No entries in words, never only by colour', () => {
    render(
      <>
        <DayCell day="Thu" date="10" fullDate="Thu 10 December" state="logged" />
        <DayCell day="Sat" date="12" fullDate="Sat 12 December" state="not-logged" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Thu 10 December, Logged' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Sat 12 December, No entries' })).toBeTruthy();
    expect(screen.getAllByTestId('logged-badge')).toHaveLength(1);
  });

  it('a future date cannot be chosen', () => {
    render(<DayCell day="Fri" date="17" fullDate="Fri 17 December" state="not-logged" future onSelect={() => {}} />);
    expect((screen.getByRole('button', { name: 'Fri 17 December, future date' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the Figma treatment keeps the fill without a badge (comparison only)', () => {
    render(<DayCell day="Thu" date="10" fullDate="Thu 10 December" state="logged" treatment="figma" />);
    expect(screen.queryByTestId('logged-badge')).toBeNull();
  });
});
