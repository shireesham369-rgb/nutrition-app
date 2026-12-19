import { useEffect, useState, type ReactNode } from 'react';
import { DayCell, NutrientRow, PortionStepper, SearchField, SegmentedControl, TextField } from '../components/index.ts';
import { contrast } from '../tokens/contrast.ts';
import { atLeast, noop, v } from './sample.ts';
import { Specimen } from './Specimen.tsx';
import styles from './showcase.module.css';

function useRatio(fg: string, bg: string) {
  const [ratio, setRatio] = useState('');
  useEffect(() => {
    const cs = getComputedStyle(document.documentElement);
    const a = cs.getPropertyValue(fg).trim();
    const b = cs.getPropertyValue(bg).trim();
    if (/^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b)) setRatio(`${(Math.floor(contrast(a, b) * 100) / 100).toFixed(2)}:1`);
  }, [fg, bg]);
  return ratio;
}

function Measured({ fg, bg, label }: { fg: string; bg: string; label: string }) {
  const r = useRatio(fg, bg);
  return (
    <span className={styles.measure} data-ratio={r}>
      {label}: {fg.slice(2)} on {bg.slice(2)} = {r}
    </span>
  );
}

function Compare({ figma, proposed }: { figma: ReactNode; proposed: ReactNode }) {
  return (
    <div className={styles.compare}>
      <div className={styles.compareCell} data-treatment="figma">
        <p className={styles.sectionLabel}>Figma (original)</p>
        {figma}
      </div>
      <div className={styles.compareCell} data-treatment="proposed">
        <p className={styles.sectionLabel}>Implemented</p>
        {proposed}
      </div>
    </div>
  );
}

export function Treatments() {
  return (
    <>
      <Specimen
        id="d4-fields"
        name="Decision 4: field outlines"
        figma="Text Field, Search Field, Portion Stepper value box"
        note="The outline is the only visible boundary of a text input, so it must reach 3:1. The existing border/brand token is used. Labels and placeholders stay as in Figma."
      >
        <Compare
          figma={
            <>
              <TextField label="Meal name" value="Salmon & rice" onChange={noop} treatment="figma" />
              <SearchField value="" onChange={noop} placeholder="Search" treatment="figma" />
              <PortionStepper value={1} onChange={noop} treatment="figma" />
              <Measured fg="--border-subtle" bg="--surface-card" label="Outline" />
            </>
          }
          proposed={
            <>
              <TextField label="Meal name" value="Salmon & rice" onChange={noop} />
              <SearchField value="" onChange={noop} placeholder="Search" />
              <PortionStepper value={1} onChange={noop} />
              <Measured fg="--border-control" bg="--surface-card" label="Outline" />
            </>
          }
        />
      </Specimen>

      <Specimen
        id="d4-day-cell"
        name="Decision 4: Day Cell Logged"
        figma="Day Cell · State=Logged"
        note="The soft fill is kept. A check badge in action/primary now marks Logged, so the state does not depend on the fill. Screen readers hear “Logged” or “No entries”."
      >
        <Compare
          figma={
            <>
              <div className={styles.inline}>
                <DayCell day="Thu" date="10" fullDate="Thursday 10 December" state="logged" treatment="figma" />
                <DayCell day="Sat" date="12" fullDate="Saturday 12 December" state="not-logged" treatment="figma" />
              </div>
              <Measured fg="--surface-brand-muted" bg="--surface-card" label="Fill" />
              <Measured fg="--border-subtle" bg="--surface-card" label="No entries ring" />
            </>
          }
          proposed={
            <>
              <div className={styles.inline}>
                <DayCell day="Thu" date="10" fullDate="Thursday 10 December" state="logged" />
                <DayCell day="Sat" date="12" fullDate="Saturday 12 December" state="not-logged" />
              </div>
              <Measured fg="--action-primary" bg="--surface-card" label="Check badge" />
              <Measured fg="--icon-on-brand" bg="--action-primary" label="Check mark" />
            </>
          }
        />
      </Specimen>

      <Specimen
        id="d4-zones"
        name="Decision 4: range and limit zones"
        figma="Nutrient Row · Goal=Range, Limit"
        note="The soft fills only decorate. The information is carried by the goal marks at each bound (3:1 and above) and the goal text beside the ruler (“Range 250–320 g”, “Limit 80 g”). The implemented ruler keeps the Figma drawing; the labelled option adds the bounds under the ruler for comparison."
      >
        <div className={styles.onCard}>
          <p className={styles.sectionLabel}>Figma ruler (implemented)</p>
          <NutrientRow name="Carbs" goalText="Range 250–320 g" goal={{ type: 'range', min: 250, max: 320 }} value={v(152)} unit="g" tone="carbs" />
          <NutrientRow name="Fat" goalText="Limit 80 g" goal={{ type: 'limit', value: 80 }} value={atLeast(52, 1)} unit="g" tone="fat" />
          <p className={styles.sectionLabel}>Labelled bounds (option, not implemented by default)</p>
          <NutrientRow name="Carbs" goalText="Range 250–320 g" goal={{ type: 'range', min: 250, max: 320 }} value={v(152)} unit="g" tone="carbs" treatment="labelled" />
          <NutrientRow name="Fat" goalText="Limit 80 g" goal={{ type: 'limit', value: 80 }} value={atLeast(52, 1)} unit="g" tone="fat" treatment="labelled" />
          <Measured fg="--progress-range" bg="--surface-card" label="Range band (decorative)" />
          <Measured fg="--progress-limit-zone" bg="--surface-card" label="Limit zone (decorative)" />
          <Measured fg="--progress-goal-mark" bg="--surface-card" label="Goal marks" />
          <Measured fg="--progress-goal-mark" bg="--progress-range" label="Goal marks on band" />
          <Measured fg="--progress-goal-mark" bg="--progress-limit-zone" label="Goal mark on zone" />
          <Measured fg="--progress-fat" bg="--surface-card" label="Lowest bar colour" />
        </div>
      </Specimen>

      <Specimen
        id="segment-selected"
        name="Segment selected state"
        figma="Segment · Selected=True"
        note="In Figma the selected segment differs only by a white pill on brand-muted (1.21:1), a soft shadow and the text colour. Approved in the PR 5 review: every segmented control uses the outlined selected segment (border/brand, 6.22:1). Screen readers hear the selected radio. The Figma pill is shown only for comparison."
      >
        <Compare
          figma={
            <>
              <SegmentedControl label="Figma segment" options={[{ value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }]} value="w" onChange={noop} treatment="figma" />
              <Measured fg="--surface-card" bg="--surface-brand-muted" label="Pill" />
            </>
          }
          proposed={
            <>
              <SegmentedControl label="Outlined segment" options={[{ value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }]} value="w" onChange={noop} />
              <Measured fg="--border-brand" bg="--surface-brand-muted" label="Outline" />
            </>
          }
        />
      </Specimen>

      <Specimen id="focus" name="Decision 2: focus ring" note="A 2 px border-focus ring with a 2 px gap, on every surface it can sit on. Press Tab to see it on any control.">
        <Measured fg="--border-focus" bg="--surface-page" label="Ring" />
        <Measured fg="--border-focus" bg="--surface-card" label="Ring" />
        <Measured fg="--border-focus" bg="--surface-brand-muted" label="Ring" />
        <Measured fg="--border-focus" bg="--surface-focus" label="Ring" />
        <Measured fg="--border-focus" bg="--surface-accent-muted" label="Ring" />
      </Specimen>

      <Specimen id="status-colours" name="Decision 3: status colours" note="Text, icon and border contrast on their surfaces.">
        {(['error', 'warning', 'success', 'info'] as const).map((t) => (
          <div key={t} className={styles.variant}>
            <p className={styles.sectionLabel}>{t}</p>
            <Measured fg={`--text-${t}`} bg={`--surface-${t}`} label="Text" />
            <Measured fg={`--text-${t}`} bg="--surface-card" label="Text" />
            <Measured fg={`--icon-${t}`} bg={`--surface-${t}`} label="Icon" />
            <Measured fg={`--border-${t}`} bg="--surface-card" label="Border" />
          </div>
        ))}
      </Specimen>

      <Specimen id="scrim" name="Decision 3: scrim (40% Base Black)" note="A still picture of an open sheet over a screen; open a real one from BottomSheet below.">
        <div className={styles.sheetDemo}>
          <div className={styles.frameContent}>
            <p className={styles.sectionHeading}>Log</p>
            <p className={styles.textBlock}>The screen behind the sheet.</p>
          </div>
          <div className={styles.sheetDemoScrim} />
          <div className={styles.sheetDemoPanel}>
            <p className={styles.cardTitle}>Choose a meal</p>
            <p className={styles.textBlock}>Breakfast · Lunch · Dinner · Snacks</p>
          </div>
        </div>
      </Specimen>
    </>
  );
}
