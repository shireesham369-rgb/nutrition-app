import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
import styles from './DayCell.module.css';

export interface DayCellProps {
  /** Figma property Day, e.g. "Thu" or "Today". */
  day: string;
  /** Figma property Date, e.g. "10". */
  date: string;
  /** Full date for screen readers, e.g. "Thursday 10 December". */
  fullDate: string;
  /** Figma property State. Days are only Logged or No entries (never "complete"). */
  state: 'logged' | 'not-logged';
  /** The selected day (month view, date picker). Shown with a ring, and announced. */
  selected?: boolean;
  /** Today's date in a date picker: a dot under the number, and announced. */
  today?: boolean;
  /** A future day: cannot be chosen, because nothing can be logged in the future. */
  future?: boolean;
  /** Makes the cell a button (date picker, month view). */
  onSelect?: () => void;
  /**
   * Decision 4. "figma": the soft Logged fill only (1.21:1 against the card). "check" (default): the
   * same fill plus a contrasting check badge, so Logged does not depend on the fill colour.
   */
  treatment?: 'figma' | 'check';
}

/** Figma component "Day Cell" (State Logged / Not logged). */
export function DayCell({ day, date, fullDate, state, selected, today, future, onSelect, treatment = 'check' }: DayCellProps) {
  const logged = state === 'logged';
  const name = `${fullDate}${today ? ', today' : ''}, ${future ? 'future date' : logged ? 'Logged' : 'No entries'}`;
  const content = (
    <>
      <span className={styles.day} aria-hidden="true">
        {day}
      </span>
      <span className={cx(styles.marker, logged ? styles.logged : styles.notLogged, selected && styles.selected)} aria-hidden="true">
        <span className={styles.date}>{date}</span>
        {today && <span className={styles.today} data-testid="today-dot" />}
        {logged && treatment === 'check' && (
          <span className={styles.badge} data-testid="logged-badge">
            <Icon name="check" size="sm" className={styles.badgeIcon} />
          </span>
        )}
      </span>
    </>
  );
  const className = cx(styles.cell, future && styles.future);
  if (onSelect) {
    return (
      <button type="button" className={cx(className, styles.button)} aria-label={name} aria-pressed={selected ?? false} disabled={future} onClick={onSelect}>
        {content}
      </button>
    );
  }
  return (
    <div className={className} role="img" aria-label={name}>
      {content}
    </div>
  );
}
