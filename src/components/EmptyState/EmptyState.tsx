import { Button, type ButtonProps } from '../Button/Button.tsx';
import { Card } from '../Card/Card.tsx';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  /** Optional short title, e.g. "No saved meals yet". */
  title?: string;
  /** The spec's exact empty-state text, e.g. "Foods you often eat together. Log them in one tap." */
  message: string;
  /** Next steps, so an empty state is never a dead end (spec: Search, no match). */
  actions?: readonly Pick<ButtonProps, 'label' | 'icon' | 'onClick' | 'styleVariant'>[];
}

/** An empty state (no Figma frame: a Card with Title/Card, Body/Small and Tonal or Tertiary buttons). */
export function EmptyState({ title, message, actions = [] }: EmptyStateProps) {
  return (
    <Card padding="panel" gap={8} className={styles.empty}>
      {title && <h2 className={styles.title}>{title}</h2>}
      <p className={styles.message}>{message}</p>
      {actions.length > 0 && (
        <div className={styles.actions}>
          {actions.map((a, i) => (
            <Button key={a.label} styleVariant={a.styleVariant ?? (i === 0 ? 'tonal' : 'tertiary')} icon={a.icon} label={a.label} onClick={a.onClick} />
          ))}
        </div>
      )}
    </Card>
  );
}
