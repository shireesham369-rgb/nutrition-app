import styles from './Tag.module.css';

/** Figma component "Tag": a non-interactive meal tag label. */
export function Tag({ label }: { label: string }) {
  return <span className={styles.tag}>{label}</span>;
}
