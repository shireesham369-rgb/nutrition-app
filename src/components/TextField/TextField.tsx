import { useId, type InputHTMLAttributes } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
import styles from './TextField.module.css';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'size'> {
  /** Figma property Label, e.g. "Meal name". */
  label: string;
  /** Figma property Value. */
  value: string;
  onChange: (value: string) => void;
  /** Help text under the field. */
  hint?: string;
  /** An error message. Shown with an icon and words, and announced; not colour alone. */
  error?: string;
  /** Text after the value, e.g. a unit ("g"). */
  suffix?: string;
  /** Decision 4 comparison only: the original Figma outline instead of the contrasting one. */
  treatment?: 'figma' | 'contrast';
}

/** Figma component "Text Field". */
export function TextField({ label, value, onChange, hint, error, suffix, treatment = 'contrast', className, id, ...rest }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx(styles.field, className)}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div
        className={cx(
          styles.box,
          treatment === 'figma' && styles.figmaOutline,
          error && styles.invalid,
          rest.disabled && styles.disabled,
        )}
      >
        <input
          {...rest}
          id={inputId}
          className={styles.input}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {suffix && (
          <span className={styles.suffix} aria-hidden="true">
            {suffix}
          </span>
        )}
      </div>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          <Icon name="info" size="sm" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
