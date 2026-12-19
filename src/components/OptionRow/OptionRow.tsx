// Option Row (code-only, from the design-system candidates): one choice in a picker sheet (meal, unit,
// goal). Built from Food Row spacing and text styles. A radio, so the chosen option is announced.
import { useId } from 'react';
import { Icon } from '../Icon/Icon.tsx';
import { cx } from '../shared/cx.ts';
import styles from './OptionRow.module.css';

export interface OptionRowProps {
  label: string;
  /** A second line, e.g. "Usually from 11:00" or "Database measure". */
  detail?: string;
  selected: boolean;
  onSelect: () => void;
  /** The radio group's name, shared by the rows of one picker. */
  name: string;
  disabled?: boolean;
}

export function OptionRow({ label, detail, selected, onSelect, name, disabled }: OptionRowProps) {
  const id = useId();
  return (
    <label className={cx(styles.row, selected && styles.selected, disabled && styles.disabled)} htmlFor={id}>
      <input id={id} className={styles.input} type="radio" name={name} checked={selected} onChange={onSelect} disabled={disabled} />
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
      <span className={styles.check} aria-hidden="true">
        {selected && <Icon name="check" size="md" />}
      </span>
    </label>
  );
}
