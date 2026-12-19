import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './RangeNavigation.module.css';

export interface RangeNavigationProps {
  /** e.g. "Thu 10 – Wed 16 December". */
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  /** Disabled for the current week or month: there is no future data. */
  nextDisabled?: boolean;
  /** "week" → "Previous week" / "Next week". */
  unit?: 'week' | 'month';
}

/** Figma frame "Range navigation" (Progress). */
export function RangeNavigation({ label, onPrevious, onNext, nextDisabled, unit = 'week' }: RangeNavigationProps) {
  return (
    <div className={styles.nav}>
      <IconButton icon="chevron-left" label={`Previous ${unit}`} surface="card" tone="emphasis" onClick={onPrevious} />
      <p className={styles.label} aria-live="polite">
        {label}
      </p>
      <IconButton icon="chevron-right" label={`Next ${unit}`} surface="card" tone="emphasis" onClick={onNext} disabled={nextDisabled} />
    </div>
  );
}
