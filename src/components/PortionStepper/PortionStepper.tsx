import { useEffect, useId, useState } from 'react';
import { cx } from '../shared/cx.ts';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './PortionStepper.module.css';

export interface PortionStepperProps {
  /** Figma property Value. */
  value: number;
  onChange: (value: number) => void;
  /** What is counted, for the buttons' names, e.g. "portion" → "Decrease portion". */
  label?: string;
  /** Lowest allowed value; the minus button is disabled there. Must be above 0 for logged foods. */
  min?: number;
  max?: number;
  step?: number;
  /** Decision 4 comparison only: the original Figma value-box outline. */
  treatment?: 'figma' | 'contrast';
}

const format = (n: number) => String(+n.toFixed(2));

/** Figma component "Portion Stepper": minus, a typed value and plus. */
export function PortionStepper({ value, onChange, label = 'portion', min = 0.25, max = 999, step = 1, treatment = 'contrast' }: PortionStepperProps) {
  const id = useId();
  const [text, setText] = useState(format(value));
  useEffect(() => setText(format(value)), [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n) && n > 0) onChange(clamp(n));
    else setText(format(value));
  };
  // Steps snap to whole multiples of step, so 1.5 + 1 → 2.5 and 1.5 − 1 → 0.5 stay predictable.
  const down = Math.max(min, value - step);
  const up = Math.min(max, value + step);

  return (
    <div className={styles.stepper} role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className={styles.hidden}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </span>
      <IconButton icon="minus" label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(down)} />
      <input
        className={cx(styles.value, treatment === 'figma' && styles.figmaOutline)}
        type="text"
        inputMode="decimal"
        aria-label={label.charAt(0).toUpperCase() + label.slice(1)}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
      />
      <IconButton icon="plus" label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(up)} />
    </div>
  );
}
