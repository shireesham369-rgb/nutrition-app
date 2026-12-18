import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './TabHeader.module.css';

/** Figma frame "Tab Header" (My Menu, Progress): the Profile button over a Display/L title. */
export function TabHeader({ title, onProfile }: { title: string; onProfile: () => void }) {
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <IconButton icon="user" label="Profile" surface="accent-muted" onClick={onProfile} />
      </div>
      <h1 className={styles.title}>{title}</h1>
    </header>
  );
}
