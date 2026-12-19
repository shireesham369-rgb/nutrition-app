import { useState } from 'react';
import { SegmentedControl } from '../components/index.ts';
import { Foundations } from './Foundations.tsx';
import { Frames } from './Frames.tsx';
import { Gallery } from './Gallery.tsx';
import { Treatments } from './Treatments.tsx';
import styles from './showcase.module.css';

export function Showcase() {
  const [calories, setCalories] = useState<'shown' | 'hidden'>('shown');
  return (
    <main className={styles.page}>
      <div className={styles.intro}>
        <h1 className={styles.title}>Design system</h1>
        <p className={styles.lead}>
          Milestone 4 review build: every component, variant and state, with its Figma name, and the nine approved frames composed from the components.
          Demo data only. Not part of the app, and never in production.
        </p>
        <nav className={styles.toc} aria-label="Sections">
          <a href="#foundations">Foundations</a>
          <a href="#components">Components</a>
          <a href="#decisions">Decisions</a>
          <a href="#frames">Frame checks</a>
        </nav>
        <SegmentedControl
          label="Calories"
          options={[
            { value: 'shown', label: 'Calories shown' },
            { value: 'hidden', label: 'Calories hidden' },
          ]}
          value={calories}
          onChange={setCalories}
        />
      </div>

      <section className={styles.part} aria-labelledby="foundations">
        <h2 id="foundations" className={styles.partTitle}>
          Foundations
        </h2>
        <Foundations />
      </section>

      <section className={styles.part} aria-labelledby="components">
        <h2 id="components" className={styles.partTitle}>
          Components
        </h2>
        <Gallery showCalories={calories === 'shown'} />
      </section>

      <section className={styles.part} aria-labelledby="decisions">
        <h2 id="decisions" className={styles.partTitle}>
          Decisions
        </h2>
        <Treatments />
      </section>

      <section className={styles.part} aria-labelledby="frames">
        <h2 id="frames" className={styles.partTitle}>
          Frame checks
        </h2>
        <Frames />
      </section>
    </main>
  );
}
