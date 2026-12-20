import { useId, useLayoutEffect, useRef } from 'react';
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

/**
 * Figma component "Search Field".
 *
 * The typed text lives in the field itself (an uncontrolled input), and `value` follows it. React never
 * writes an older value over text the person has just typed: in WebKit, text typed while a screen was
 * still rendering its first results could otherwise be replaced by an empty field (M7 investigation).
 * After each render the field and `value` are reconciled: a new `value` from outside (Clear, a restored
 * search) is written into the field, and text the field holds that `value` does not yet reflect is reported.
 */
export function SearchField({ value, onChange, placeholder, label, treatment = 'contrast' }: SearchFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    if (value !== shown.current) {
      // Changed from outside since the last render.
      shown.current = value;
      if (el.value !== value) el.value = value;
    } else if (el.value !== value) {
      // Typed, but not yet reported.
      shown.current = el.value;
      onChange(el.value);
    }
  });
  const report = (text: string) => {
    shown.current = text;
    onChange(text);
  };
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
        defaultValue={value}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        onChange={(e) => report(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className={styles.clear}
          aria-label="Clear search"
          onClick={() => {
            if (input.current) input.current.value = '';
            report('');
            input.current?.focus();
          }}
        >
          <Icon name="x" size="md" />
        </button>
      )}
    </div>
  );
}
