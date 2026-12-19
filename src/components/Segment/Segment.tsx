import { useId } from 'react';
import { cx } from '../shared/cx.ts';
import styles from './Segment.module.css';

export interface SegmentOption<V extends string> {
  value: V;
  label: string;
}

export interface SegmentedControlProps<V extends string> {
  /** Accessible name of the group, e.g. "Show". */
  label: string;
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /**
   * Selected-state treatment. "outlined" (the default, approved in the PR 5 review) adds a
   * border/brand outline (6.22:1) to the white selected pill, so the state does not rely on its
   * 1.21:1 fill difference. "figma" is the original Figma pill, kept only for the showcase comparison.
   */
  treatment?: 'figma' | 'outlined';
}

/**
 * Figma component "Segment" (Selected True/False) inside its "Segmented control" track.
 * Built on native radio buttons, so arrow keys move between segments.
 */
export function SegmentedControl<V extends string>({ label, options, value, onChange, treatment = 'outlined' }: SegmentedControlProps<V>) {
  const name = useId();
  return (
    <div className={cx(styles.track, treatment === 'outlined' && styles.outlined)} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className={cx(styles.segment, o.value === value && styles.selected)}>
          <input
            className={styles.input}
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span className={styles.label}>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
