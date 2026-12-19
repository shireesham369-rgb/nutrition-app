import styles from './FocusCard.module.css';

export interface FocusCardProps {
  /** Figma property Eyebrow, e.g. "Your focus · Build muscle". */
  eyebrow: string;
  /** Figma property Observation: one factual sentence about logged food. */
  observation: string;
  /** Figma property Support. */
  support?: string;
  /** Figma properties Action label and Show action. */
  action?: { label: string; onClick: () => void };
}

/** Figma component "Focus Card". */
export function FocusCard({ eyebrow, observation, support, action }: FocusCardProps) {
  return (
    <section className={styles.card} aria-label={eyebrow}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <p className={styles.observation}>{observation}</p>
      {support && <p className={styles.support}>{support}</p>}
      {action ? (
        <button type="button" className={styles.action} onClick={action.onClick}>
          {action.label}
        </button>
      ) : (
        <span className={styles.end} />
      )}
    </section>
  );
}
