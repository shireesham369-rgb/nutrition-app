import { useRef, type ReactNode, type RefObject } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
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
  /** Opens the calendar, or closes it again. */
  onChooseDate: () => void;
  calendarOpen?: boolean;
  /** The open calendar. A Popover given here opens right below the date. */
  calendar?: (date: RefObject<HTMLButtonElement | null>) => ReactNode;
  /** True on today: future dates cannot be logged. */
  nextDisabled?: boolean;
  onProfile: () => void;
}

/** The V2 Today header: the title, the date between its two arrows as one group, and Profile on the right. */
export function DateHeader({ title, dateLabel, onPreviousDay, onNextDay, onChooseDate, calendarOpen = false, calendar, nextDisabled, onProfile }: DateHeaderProps) {
  const date = useRef<HTMLButtonElement>(null);
  const chooseDate = () => {
    date.current?.focus({ preventScroll: true }); // Safari does not focus a tapped button
    onChooseDate();
  };
  return (
    <header className={cx(styles.header, calendarOpen && styles.raised)}>
      <div className={styles.main}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.dateNav} role="group" aria-label="Date">
          <IconButton icon="chevron-left" label="Previous day" surface="none" tone="emphasis" onClick={onPreviousDay} />
          <span className={styles.date} aria-live="polite">
            <button ref={date} type="button" className={styles.choose} aria-haspopup="dialog" aria-expanded={calendarOpen} onClick={chooseDate}>
              <span>
                {dateLabel}
                <VisuallyHidden>, choose a date</VisuallyHidden>
              </span>
              <Icon name="chevron-down" size="sm" className={cx(styles.chevron, calendarOpen && styles.chevronOpen)} />
            </button>
          </span>
          <IconButton icon="chevron-right" label="Next day" surface="none" tone="emphasis" onClick={onNextDay} disabled={nextDisabled} />
        </div>
      </div>
      {calendarOpen && calendar?.(date)}
      <IconButton icon="user" label="Profile" surface="card" onClick={onProfile} />
    </header>
  );
}
