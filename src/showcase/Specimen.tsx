import type { ReactNode } from 'react';
import styles from './showcase.module.css';

/** A labelled showcase entry: the code name, the Figma name and an optional note. */
export function Specimen({ id, name, figma, note, children, surface = 'page' }: { id: string; name: string; figma?: string; note?: ReactNode; children: ReactNode; surface?: 'page' | 'card' }) {
  return (
    <section className={styles.specimen} data-specimen={id} aria-labelledby={`spec-${id}`}>
      <header className={styles.specimenHeader}>
        <h3 id={`spec-${id}`} className={styles.specimenName}>
          {name}
        </h3>
        <p className={styles.figmaName}>{figma ? `Figma: ${figma}` : 'No Figma frame: built from existing components and tokens'}</p>
        {note && <p className={styles.note}>{note}</p>}
      </header>
      <div className={surface === 'card' ? styles.onCard : styles.onPage}>{children}</div>
    </section>
  );
}

export function Variant({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.variant}>
      <p className={styles.variantLabel}>{label}</p>
      {children}
    </div>
  );
}
