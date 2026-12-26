// Option D1, kept for comparison: calories as a ring. The chosen arrangement (D2) is in the app's components.
import { CalorieSummary } from '../../components/index.ts';
import { Amount, Details, Missing, type SummaryRow } from '../../components/DaySummary/DaySummary.tsx';
import { outcomeText, plotted, upperOf } from '../../components/shared/goalText.ts';
import styles from './summary.module.css';

// Ring geometry on a 128-unit square. A full ring is the target, the limit, or the top of the range.
const R = 58;
const LENGTH = 2 * Math.PI * R;

/** D1: calories as a ring. Without a target there is nothing to be a share of, so no ring is drawn. */
export function CalorieRing(props: SummaryRow) {
  const { name, goal, goalText, value, unit, outcome, onSelect } = props;
  if (!goal) return <CalorieSummary {...props} />;
  const amount = plotted(value);
  const share = amount === null ? 0 : Math.min(1, amount / upperOf(goal));
  const angle = share * 2 * Math.PI - Math.PI / 2;
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.ringRow}>
      <div className={styles.ring}>
        <svg viewBox="0 0 128 128" aria-hidden="true" focusable="false">
          <g transform="rotate(-90 64 64)">
            <circle className={styles.ringTrack} cx={64} cy={64} r={R} />
            {goal.type === 'range' && (
              <circle className={styles.ringRange} cx={64} cy={64} r={R} strokeDasharray={`${(1 - goal.min / goal.max) * LENGTH} ${LENGTH}`} strokeDashoffset={(-goal.min / goal.max) * LENGTH} />
            )}
            {share > 0 && <circle className={styles.ringFill} cx={64} cy={64} r={R} strokeDasharray={`${share * LENGTH} ${LENGTH}`} />}
            {/* The bottom of the range, over the fill. Its top is where the ring closes. */}
            {goal.type === 'range' && <line className={styles.ringMark} x1={R - 6} x2={R + 6} transform={`translate(64 64) rotate(${(goal.min / goal.max) * 360})`} />}
          </g>
          {share > 0 && share < 1 && value?.kind === 'at-least' && <circle className={styles.ringHollow} cx={64 + R * Math.cos(angle)} cy={64 + R * Math.sin(angle)} r={4} />}
        </svg>
        <span>
          <Amount value={value} unit={unit} size="sizeRing" />
        </span>
      </div>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        {goalText && <span className={styles.goal}>{goalText}</span>}
        {status && <span className={styles.note}>{status}</span>}
        <Missing value={value} />
      </div>
      <Details name={name} onSelect={onSelect} />
    </div>
  );
}
