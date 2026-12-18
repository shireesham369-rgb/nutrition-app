import { Button } from '../Button/Button.tsx';
import styles from './ActionBar.module.css';

export interface ActionBarProps {
  /** Figma properties Summary and Show summary, e.g. "Adds 290 kcal · 32 g protein to Dinner". */
  summary?: string;
  /** The primary action. Busy while its write runs. */
  action: { label: string; onClick: () => void; busy?: boolean; disabled?: boolean };
  /** An optional second action shown above the primary (ConfirmSheet's Cancel). */
  secondary?: { label: string; onClick: () => void };
}

/** Figma component "Action Bar": a summary line and the primary button, pinned at the bottom. */
export function ActionBar({ summary, action, secondary }: ActionBarProps) {
  return (
    <div className={styles.bar}>
      {summary && (
        <p className={styles.summary} aria-live="polite">
          {summary}
        </p>
      )}
      {secondary && <Button styleVariant="outline" label={secondary.label} onClick={secondary.onClick} />}
      <Button styleVariant="primary" label={action.label} onClick={action.onClick} busy={action.busy} disabled={action.disabled} />
    </div>
  );
}
