import { useId, useRef } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
import styles from './SearchField.module.css';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Figma property Placeholder, e.g. "Search foods". */
  placeholder: string;
  /** Accessible label (visually the placeholder and search icon identify the field). */
  label?: string;
  /** Decision 4 comparison only: the original Figma outline instead of the contrasting one. */
  treatment?: 'figma' | 'contrast';
}

/** Figma component "Search Field". */
export function SearchField({ value, onChange, placeholder, label, treatment = 'contrast' }: SearchFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cx(styles.field, treatment === 'figma' && styles.figmaOutline)}>
      <Icon name="search" size="md" className={styles.icon} />
      <input
        ref={input}
        id={id}
        className={styles.input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className={styles.clear}
          aria-label="Clear search"
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <Icon name="x" size="md" />
        </button>
      )}
    </div>
  );
}
