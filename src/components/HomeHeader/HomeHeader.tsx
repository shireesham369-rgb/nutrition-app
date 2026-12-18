import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './HomeHeader.module.css';

export interface HomeHeaderProps {
  /** e.g. "Wed, 16 December". */
  dateLabel: string;
  /** Display/L title, e.g. "Today" or "Log". */
  title: string;
  onPreviousDay: () => void;
  onNextDay: () => void;
  /** True on today: future dates cannot be logged. */
  nextDisabled?: boolean;
  onProfile: () => void;
}

/** Figma component "Home Header": date navigation, Profile and the screen title. */
export function HomeHeader({ dateLabel, title, onPreviousDay, onNextDay, nextDisabled, onProfile }: HomeHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.dateRow}>
        <div className={styles.dateNav}>
          <IconButton icon="chevron-left" label="Previous day" surface="card" tone="emphasis" onClick={onPreviousDay} />
          <p className={styles.date} aria-live="polite">
            {dateLabel}
          </p>
          <IconButton
            icon="chevron-right"
            label="Next day"
            surface="card"
            tone="emphasis"
            onClick={onNextDay}
            disabled={nextDisabled}
          />
        </div>
        <IconButton icon="user" label="Profile" surface="accent-muted" onClick={onProfile} />
      </div>
      <h1 className={styles.title}>{title}</h1>
    </header>
  );
}
