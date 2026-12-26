import { Icon } from '../Icon/Icon.tsx';
import styles from './AddButton.module.css';

export interface AddButtonProps {
  /** What it logs to, e.g. "Log food" or "Log food for yesterday". */
  label: string;
  onClick: () => void;
}

/** The round Add button beside the three tabs (V2 Today, layout C3): an action, not a fourth tab. */
export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <div className={styles.dock}>
      <button type="button" className={styles.add} aria-label={label} onClick={onClick}>
        <Icon name="plus" />
      </button>
    </div>
  );
}
