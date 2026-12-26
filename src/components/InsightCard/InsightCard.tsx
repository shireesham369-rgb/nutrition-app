import styles from './InsightCard.module.css';

export interface InsightCardProps {
  /** e.g. "Your focus · Build muscle". */
  eyebrow: string;
  observation: string;
  support?: string;
  action?: { label: string; onClick: () => void };
}

/** One supportive, factual insight in soft apricot, quieter than the V1 Focus card (V2 Today, layout C3). */
export function InsightCard({ eyebrow, observation, support, action }: InsightCardProps) {
  return (
    <section className={styles.insight} aria-label="Insight">
      <p className={styles.eyebrow}>{eyebrow}</p>
      <p className={styles.observation}>{observation}</p>
      {support && <p className={styles.support}>{support}</p>}
      {action && (
        <button type="button" className={styles.action} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}
