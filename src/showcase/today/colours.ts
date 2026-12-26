// Nutrient colours proposed for Option C2 (product owner's review, 24 Dec 2026). They are not design tokens:
// they stay in this showcase until approved. If they are, --progress-carbs, --progress-protein and
// --progress-fat point to the new fills, and the three -track names and --progress-ring-track are added.
import type { CSSProperties } from 'react';

export type Colours = 'proposed' | 'adjusted' | 'existing';
export type Macro = 'carbs' | 'protein' | 'fat';

export const FILLS: Record<'proposed' | 'adjusted', Record<Macro, string>> = {
  proposed: { carbs: '#b58a4e', protein: '#78864b', fat: '#bd8069' },
  // The same hues, darkened until each is at least 3:1 on its own track.
  adjusted: { carbs: '#a3773a', protein: '#78864b', fat: '#af6e56' },
};
export const TRACKS: Record<Macro, string> = { carbs: '#f2e9da', protein: '#e7ebdb', fat: '#f4e5de' };

/** The custom properties for a part of the page. "existing" is the olive bar that Today has now. */
export function colourStyle(colours: Colours): CSSProperties {
  const of = (m: Macro): [string, string] => (colours === 'existing' ? ['var(--progress-fill)', 'var(--progress-track)'] : [FILLS[colours][m], TRACKS[m]]);
  return Object.fromEntries((['carbs', 'protein', 'fat'] as const).flatMap((m) => [[`--progress-${m}`, of(m)[0]], [`--progress-${m}-track`, of(m)[1]]]));
}
