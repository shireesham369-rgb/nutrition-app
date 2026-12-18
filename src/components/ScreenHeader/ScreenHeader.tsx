import type { ReactNode } from 'react';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './ScreenHeader.module.css';

export interface ScreenHeaderProps {
  /** Figma property Title, e.g. "Add to Dinner". */
  title: string;
  /** The leading button: back (chevron-left) or close (x). */
  leading: { kind: 'back' | 'close'; label?: string; onClick: () => void };
  /** Figma "Trailing slot" (44 px), e.g. a Done button. */
  trailing?: ReactNode;
  /** Heading level: 1 on a full screen, 2 inside a sheet. */
  headingLevel?: 1 | 2;
  titleId?: string;
}

/** Figma component "Screen Header". */
export function ScreenHeader({ title, leading, trailing, headingLevel = 1, titleId }: ScreenHeaderProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <header className={styles.header}>
      <IconButton
        icon={leading.kind === 'back' ? 'chevron-left' : 'x'}
        label={leading.label ?? (leading.kind === 'back' ? 'Back' : 'Close')}
        surface="card"
        onClick={leading.onClick}
      />
      <Heading id={titleId} className={styles.title}>
        {title}
      </Heading>
      <div className={styles.trailing}>{trailing}</div>
    </header>
  );
}
