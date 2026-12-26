import { IconButton } from '../IconButton/IconButton.tsx';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import styles from './DateHeader.module.css';

export interface DateHeaderProps {
  /** "Today", "Yesterday" or the weekday. */
  title: string;
  /** e.g. "Wed, 23 December". */
  dateLabel: string;
  onPreviousDay: () => void;
  onNextDay: () => void;
  /** Opens the calendar. */
  onChooseDate: () => void;
  /** True on today: future dates cannot be logged. */
  nextDisabled?: boolean;
  onProfile: () => void;
}

/** The V2 Today header: the title, the date between its two arrows as one group, and Profile on the right. */
export function DateHeader({ title, dateLabel, onPreviousDay, onNextDay, onChooseDate, nextDisabled, onProfile }: DateHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.main}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.dateNav} role="group" aria-label="Date">
          <IconButton icon="chevron-left" label="Previous day" surface="none" tone="emphasis" onClick={onPreviousDay} />
          <span className={styles.date} aria-live="polite">
            <button type="button" className={styles.choose} aria-haspopup="dialog" onClick={onChooseDate}>
              {dateLabel}
              <VisuallyHidden>, choose a date</VisuallyHidden>
            </button>
          </span>
          <IconButton icon="chevron-right" label="Next day" surface="none" tone="emphasis" onClick={onNextDay} disabled={nextDisabled} />
        </div>
      </div>
      <IconButton icon="user" label="Profile" surface="card" onClick={onProfile} />
    </header>
  );
}
