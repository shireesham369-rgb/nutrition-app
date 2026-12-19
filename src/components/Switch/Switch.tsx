// Switch (code-only, from the design-system candidates): an on/off setting such as calorie visibility.
// A native checkbox with role switch, so its state is announced; colours from the Segment tokens.
import { useId } from 'react';
import { cx } from '../shared/cx.ts';
import styles from './Switch.module.css';

export interface SwitchProps {
  label: string;
  /** Help text under the label. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, hint, checked, onChange, disabled }: SwitchProps) {
  const id = useId();
  return (
    <div className={styles.row}>
      <label className={styles.text} htmlFor={id}>
        <span className={styles.label}>{label}</span>
        {hint && (
          <span id={`${id}-hint`} className={styles.hint}>
            {hint}
          </span>
        )}
      </label>
      <span className={cx(styles.track, checked && styles.on)}>
        <input
          id={id}
          className={styles.input}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className={styles.thumb} aria-hidden="true" />
      </span>
    </div>
  );
}
