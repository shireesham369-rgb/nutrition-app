import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SegmentedControl } from './Segment.tsx';
import styles from './Segment.module.css';

afterEach(cleanup);
const options = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }] as const;

describe('SegmentedControl', () => {
  it('is a radio group whose selected option is announced', () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Range" options={options} value="week" onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: 'Range' })).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Week' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onChange).toHaveBeenCalledWith('month');
  });

  it('uses the outlined selected segment by default', () => {
    render(<SegmentedControl label="Range" options={options} value="week" onChange={() => {}} />);
    expect(screen.getByRole('radiogroup').className).toContain(styles.outlined);
    cleanup();
    render(<SegmentedControl label="Range" options={options} value="week" onChange={() => {}} treatment="figma" />);
    expect(screen.getByRole('radiogroup').className).not.toContain(styles.outlined);
  });
});
