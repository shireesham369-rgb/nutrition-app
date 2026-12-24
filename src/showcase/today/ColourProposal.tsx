// The nutrient colours proposed for C2, on the three places that would share them: Today, Nutrition details and
// Progress. The real screens keep the approved tokens until the product owner approves new ones.
import { Card, NutrientRow, TrendChart, type NutrientTone } from '../../components/index.ts';
import { goalFor, NUTRIENT_META } from '../../app/nutrients.ts';
import { SAMPLE_TARGETS } from '../../app/sampleData.ts';
import { ratioText } from '../../tokens/contrast.ts';
import { colourStyle, FILLS, TRACKS } from './colours.ts';
import styles from './c2.module.css';

const MACROS = ['carbs', 'protein', 'fat'] as const;
const EATEN = { carbs: 126, protein: 84, fat: 42 };
const WEEK = [96, 120, 88, 131, 104, 142, 84];

export function ColourProposal() {
  return (
    <main className={styles.proposal}>
      <h1 className={styles.title}>Nutrient color proposal</h1>
      <p className={styles.mealDetail}>Not approved tokens. Colors name the nutrient, never success or failure, and every amount is also in text. A bar needs 3:1 against what is next to it to be seen clearly.</p>
      {(['proposed', 'adjusted'] as const).map((set) => (
        <section key={set} className={styles.proposal} style={colourStyle(set)} aria-label={set === 'proposed' ? 'As proposed' : 'Slightly darker'}>
          <h2 className={styles.sectionTitle}>{set === 'proposed' ? 'As proposed' : 'Slightly darker carbs and fat'}</h2>
          <div className={styles.swatches}>
            {MACROS.map((m) => (
              <div key={m} className={styles.swatch}>
                <span className={styles.macroName}>{NUTRIENT_META[m].name}</span>
                <span className={styles.chip} style={{ background: FILLS[set][m] }} />
                <span className={styles.chip} style={{ background: TRACKS[m] }} />
                <span className={styles.small}>{`${FILLS[set][m].toUpperCase()} on ${TRACKS[m].toUpperCase()}`}</span>
                <span className={styles.note}>{`${ratioText(FILLS[set][m], TRACKS[m])} on its track`}</span>
                <span className={styles.note}>{`${ratioText(FILLS[set][m], '#ffffff')} on white`}</span>
              </div>
            ))}
          </div>
          <Card aria-label={`Nutrition details, ${set}`}>
            <h3 className={styles.macroName}>Nutrition details</h3>
            {MACROS.map((m) => (
              <NutrientRow key={m} name={NUTRIENT_META[m].name} unit="g" tone={m as NutrientTone} value={{ kind: 'value', value: EATEN[m], decimals: 0, estimated: false, missing: 0 }} {...goalFor(m, SAMPLE_TARGETS[m])} />
            ))}
          </Card>
          <Card aria-label={`Progress, ${set}`}>
            <h3 className={styles.macroName}>Progress, protein</h3>
            <TrendChart
              summary="Protein for seven demo days, with a 140 g target"
              tone="protein"
              goal={{ type: 'target', value: 140 }}
              days={WEEK.map((value, i) => ({ date: `2026-12-${17 + i}`, label: 'TFSSMTW'[i], state: 'complete', value, spoken: `${value} g` }))}
            />
          </Card>
        </section>
      ))}
    </main>
  );
}
