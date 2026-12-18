import { useEffect, useState } from 'react';
import brandCss from '../tokens/brand.css?raw';
import aliasCss from '../tokens/alias.css?raw';
import mappedCss from '../tokens/mapped.css?raw';
import extensionsCss from '../tokens/extensions.css?raw';
import snapshot from '../tokens/figma-variables.json';
import { parseCustomProperties } from '../tokens/resolve.ts';
import { textStyleClassName } from '../tokens/generate.ts';
import typography from '../tokens/typography.module.css';
import { Icon, ICON_NAMES } from '../components/index.ts';
import { Specimen } from './Specimen.tsx';
import styles from './showcase.module.css';

const colours = (css: string, filter: (n: string) => boolean = () => true) =>
  [...parseCustomProperties(css).entries()].filter(([n, value]) => filter(n) && !/^(var\(--brand-(typography|spacing|corner))/.test(value) && !n.startsWith('--font-') && !n.startsWith('--letter-') && !n.startsWith('--text-case-') && !n.startsWith('--elevation-'));

function useComputed(names: string[]) {
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const cs = getComputedStyle(document.documentElement);
    setValues(Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join()]);
  return values;
}

function Swatches({ entries }: { entries: [string, string][] }) {
  const computed = useComputed(entries.map(([n]) => n));
  return (
    <div className={styles.swatches}>
      {entries.map(([name, ref]) => (
        <div key={name} className={styles.swatch}>
          <span className={styles.chip} style={{ background: `var(${name})` }} />
          <span className={styles.swatchName}>{name.slice(2)}</span>
          <span className={styles.swatchValue}>
            {ref.startsWith('var(') ? `${ref.slice(6, -1)} · ` : ''}
            {computed[name]}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Foundations() {
  const mapped = colours(mappedCss);
  const extensionColours = colours(extensionsCss);
  const alias = colours(aliasCss);
  const brand = colours(brandCss, (n) => n.startsWith('--brand-color'));
  const spacing = [...parseCustomProperties(brandCss).entries()].filter(([n]) => n.startsWith('--brand-spacing'));
  const radius = [...parseCustomProperties(brandCss).entries()].filter(([n]) => n.startsWith('--brand-corner-radius'));
  return (
    <>
      <Specimen id="mapped-colours" name="Mapped colours (44)" figma="Variables · Mapped (Light)" note="Components use only these, the approved code-only extensions below, and the Brand spacing, radius and type variables.">
        <Swatches entries={mapped} />
      </Specimen>
      <Specimen id="extension-colours" name="Code-only extensions" figma="None: approved decisions 2, 3 and 4 (each points to an existing Alias value)">
        <Swatches entries={extensionColours} />
      </Specimen>
      <Specimen id="alias-colours" name="Alias colours (51)" figma="Variables · Alias (Light)">
        <Swatches entries={alias} />
      </Specimen>
      <Specimen id="brand-colours" name="Brand colours (79)" figma="Variables · Brand (Default)">
        <Swatches entries={brand} />
      </Specimen>
      <Specimen id="type" name="Text styles (13)" figma="Text styles">
        {snapshot.textStyles.map((s) => (
          <div key={s.name} className={styles.typeRow}>
            <span className={styles.measure}>
              {s.name} · {s.fontFamily} {s.fontStyle} {s.fontSize}/{s.lineHeightPx}
              {s.letterSpacingPercent ? ` · ${s.letterSpacingPercent}%` : ''}
              {s.textCase === 'UPPER' ? ' · uppercase' : ''}
            </span>
            <span className={typography[textStyleClassName(s.name)]}>{s.fontSize >= 40 ? 'Today' : 'Greek yogurt with honey 1,420'}</span>
          </div>
        ))}
      </Specimen>
      <Specimen id="spacing" name="Spacing scale (4-point)" figma="Variables · Brand · Spacing/Spacing Scale">
        {spacing.map(([n, value]) => (
          <div key={n} className={styles.scaleRow}>
            <span className={styles.measure} style={{ minWidth: 'var(--brand-spacing-spacing-scale-48)' }}>
              {value}
            </span>
            <span className={styles.scaleBar} style={{ width: `var(${n})` }} />
          </div>
        ))}
      </Specimen>
      <Specimen id="radius" name="Radius scale" figma="Variables · Brand · Corner Radius/Radius Scale">
        <div className={styles.row}>
          {radius.map(([n, value]) => (
            <div key={n} className={styles.iconCell}>
              <span className={styles.radiusBox} style={{ borderRadius: `var(${n})` }} />
              <span className={styles.measure}>{value}</span>
            </div>
          ))}
        </div>
      </Specimen>
      <Specimen id="elevation" name="Elevation" figma="Effect styles · Elevation/Low, Medium, High">
        {['low', 'medium', 'high'].map((e) => (
          <div key={e} className={styles.elevationBox} style={{ boxShadow: `var(--elevation-${e})` }}>
            <span className={styles.measure}>Elevation/{e[0].toUpperCase() + e.slice(1)}</span>
          </div>
        ))}
      </Specimen>
      <Specimen id="icons" name="Icons (18)" figma="Icon/* (Lucide)">
        <div className={styles.iconGrid}>
          {ICON_NAMES.map((n) => (
            <div key={n} className={styles.iconCell}>
              <Icon name={n} />
              <span className={styles.measure}>{n}</span>
            </div>
          ))}
        </div>
      </Specimen>
    </>
  );
}
