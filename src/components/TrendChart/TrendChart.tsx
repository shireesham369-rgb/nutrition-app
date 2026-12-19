// Trend Chart (code-only, plain SVG, from the Progress frame): one bar per day for one nutrient, with
// the person's own target drawn as a line or band. Missing data is never drawn as zero:
//   complete → solid bar · partial → outlined bar to the lower bound, read as "at least"
//   unknown → no bar, a "?" mark · no entries → a dashed stub, left out of averages.
import type { NutrientGoal, NutrientTone } from '../NutrientRow/NutrientRow.tsx';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import { cx } from '../shared/cx.ts';
import styles from './TrendChart.module.css';

export interface TrendDay {
  date: string;
  /** Axis label: "T" (week) or "7" (month); empty to leave a month day unlabelled. */
  label: string;
  state: 'complete' | 'partial' | 'unknown' | 'no-entries';
  /** The known amount (a lower bound when partial), or null. */
  value: number | null;
  /** How it is read: "Thursday 10 December: 116 g" or "…: at least 80 g, unknown for 1 food". */
  spoken: string;
}

export interface TrendChartProps {
  /** One sentence that says what the chart shows. */
  summary: string;
  days: readonly TrendDay[];
  goal?: NutrientGoal;
  tone?: NutrientTone;
}

const H = 100;

export function TrendChart({ summary, days, goal, tone = 'protein' }: TrendChartProps) {
  const values = days.map((d) => d.value ?? 0);
  const goalTop = goal ? (goal.type === 'range' ? goal.max : goal.value) : 0;
  const max = Math.max(...values, goalTop, 1) * 1.08;
  const y = (v: number) => H - (v / max) * H;
  const n = days.length;
  const slot = 100 / n;
  const barW = slot * (n > 10 ? 0.6 : 0.5);
  return (
    <figure className={cx(styles.chart, styles[`tone-${tone}`])}>
      <VisuallyHidden>
        <figcaption>{summary}</figcaption>
      </VisuallyHidden>
      <div className={styles.plot}>
        <svg className={styles.svg} viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {goal?.type === 'range' && <rect className={styles.range} x={0} width={100} y={y(goal.max)} height={y(goal.min) - y(goal.max)} />}
          {days.map((d, i) => {
            if (d.value === null || d.value <= 0 || (d.state !== 'complete' && d.state !== 'partial')) return null;
            const x = i * slot + (slot - barW) / 2;
            return (
              <rect
                key={d.date}
                className={d.state === 'partial' ? styles.partial : styles.bar}
                x={x}
                width={barW}
                y={y(d.value)}
                height={H - y(d.value)}
                rx={0.8}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          {goal?.type === 'range' ? (
            <>
              <line className={styles.goal} x1={0} x2={100} y1={y(goal.min)} y2={y(goal.min)} vectorEffect="non-scaling-stroke" />
              <line className={styles.goal} x1={0} x2={100} y1={y(goal.max)} y2={y(goal.max)} vectorEffect="non-scaling-stroke" />
            </>
          ) : goal ? (
            <line className={cx(styles.goal, goal.type === 'limit' && styles.limit)} x1={0} x2={100} y1={y(goal.value)} y2={y(goal.value)} vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        <div className={styles.marks} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {days.map((d) => (
            <span key={d.date} className={styles.markCell}>
              {d.state === 'no-entries' && <span className={styles.stub} />}
              {d.state === 'unknown' && <span className={styles.unknown}>?</span>}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.labels} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {days.map((d) => (
          <span key={d.date} className={styles.label}>
            {d.label}
          </span>
        ))}
      </div>
      <VisuallyHidden>
        <ul>
          {days.map((d) => (
            <li key={d.date}>{d.spoken}</li>
          ))}
        </ul>
      </VisuallyHidden>
    </figure>
  );
}
