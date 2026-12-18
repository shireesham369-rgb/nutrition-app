import { Button } from '../Button/Button.tsx';
import { MealCount } from '../MealCount/MealCount.tsx';
import styles from './FoodLogSummary.module.css';

export type FoodLogSummaryProps =
  | {
      /** Figma property State. */
      state: 'logged';
      /** e.g. "7 foods logged". */
      title: string;
      /** Meals with at least one food, in meal order. */
      meals: readonly { meal: string; count: number }[];
      onLogFood: () => void;
    }
  | {
      state: 'empty';
      title?: string;
      message?: string;
      onLogFood: () => void;
    };

/** Figma component "Food Log Summary" (States Logged and Empty). */
export function FoodLogSummary(props: FoodLogSummaryProps) {
  if (props.state === 'empty') {
    return (
      <section className={styles.empty} aria-label="Food log">
        <div className={styles.emptyText}>
          <h2 className={styles.title}>{props.title ?? 'No foods logged yet'}</h2>
          <p className={styles.message}>{props.message ?? 'Your nutrition will appear here'}</p>
        </div>
        <Button styleVariant="tonal" icon="plus" label="Log food" onClick={props.onLogFood} />
      </section>
    );
  }
  return (
    <section className={styles.logged} aria-label="Food log">
      <div className={styles.header}>
        <h2 className={styles.title}>{props.title}</h2>
        <Button styleVariant="tertiary" icon="plus" label="Log food" onClick={props.onLogFood} />
      </div>
      <ul className={styles.meals}>
        {props.meals.map((m) => (
          <li key={m.meal}>
            <MealCount meal={m.meal} count={m.count} />
          </li>
        ))}
      </ul>
    </section>
  );
}
