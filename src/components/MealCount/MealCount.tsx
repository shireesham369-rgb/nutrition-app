import styles from './MealCount.module.css';

/** Figma component "Meal Count": a meal name and its number of foods. */
export function MealCount({ meal, count }: { meal: string; count: number }) {
  return (
    <span className={styles.count}>
      <span className={styles.meal}>{meal}</span>
      <span className={styles.number}>{count}</span>
    </span>
  );
}
