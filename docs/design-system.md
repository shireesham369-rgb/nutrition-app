# Design system (Milestone 4)

How the code design system maps to the frozen Figma file, and every place where code adds to or differs from it, so the two can be reconciled later. Figma was only read, never changed.

## Token layers

| Layer | File | Source | Naming |
|---|---|---|---|
| Brand | `src/tokens/brand.css` | generated from the snapshot | `--brand-` + Figma path, e.g. `--brand-color-olive-700` |
| Alias | `src/tokens/alias.css` | generated | `--alias-color-primary-default` |
| Mapped | `src/tokens/mapped.css` | generated | Figma name, e.g. `--surface-card`, `--text-primary` |
| Text and effect styles | `mapped.css`, `typography.module.css` | generated | `--font-<style>`, `.bodyDefault`, `--elevation-low` |
| Code-only extensions | `src/tokens/extensions.css` | hand-written | Mapped style names |
| Code-only sizes | `src/tokens/sizes.css` | hand-written | `--size-*`, `--border-width-*`, `--motion-*`, `--layer-*` |

- Components use Mapped colour tokens only. Spacing, radius and type come from the Brand scales through their Figma names (decision 1: no extra layers for non-colour foundations). `tokenUse.test.ts` fails on any hex, rgb, raw px/rem/ms value, Brand colour or Alias token in component CSS.
- Type sizes and line heights are in rem. At the default 16 px root they equal the Figma px values exactly. They follow the reader's text size.
- `npm run tokens` regenerates the files from `src/tokens/figma-variables.json`.

### Snapshot check and live drift

`tokens.test.ts` checks the CSS against the **saved snapshot** (captured 2026-12-18: 125 Brand, 51 Alias and 44 Mapped variables, 13 text styles, 3 effect styles). It cannot see changes made in Figma after that date. Detecting **live drift** needs a new read-only capture of the Figma file, a fresh snapshot, then `npm run tokens` and the tests.

## Code-only extensions

Each one points to an existing Alias value. No new colour value is added.

| Token | Value | Decision |
|---|---|---|
| `--action-primary-hover`, `-pressed` | Primary Hover, Pressed | 2 |
| `--surface-brand-muted-hover`, `-pressed` | Primary Soft, Primary Border | 2 |
| `--surface-card-hover`, `-pressed` | Primary Subtle, Primary Muted | 2 |
| `--surface-accent-muted-hover`, `-pressed` | Secondary Soft, Secondary Default | 2 |
| `--surface-disabled`, `--text-disabled`, `--border-disabled` | Neutral Subtle, Neutral Disabled, Neutral Border | 2 |
| `--border-focus` | Primary Default | 2 |
| `--surface/text/icon/border-{error,success,info}` | Subtle / Strong / Default / Default | 3 |
| `--surface/text-warning`; `--icon/border-warning` | Subtle / Strong; **Strong** (Default is 2.91:1 on the warning surface) | 3 |
| `--surface-scrim` | Base Black at 40% | 3 |
| `--border-control` | `--border-brand` | 4 |

Hover applies only on hover-capable devices (`@media (hover: hover)`). Pressed applies on touch too.

## Decision 4: low non-text contrast

Measured by `contrast.test.ts` (WCAG 2.2 ratios, rounded down). The showcase shows each original and proposed treatment side by side, with live ratios.

| Element | Figma | Measured | Code treatment | Measured |
|---|---|---|---|---|
| Text Field, Search Field, Portion Stepper outline | border/subtle | 1.25:1 on card | `--border-control` (border/brand) | 7.55:1 |
| Day Cell, logged | brand-muted fill only | 1.21:1 on card | fill kept, plus a check badge in action/primary; "Logged"/"No entries" in the accessible name | 7.55:1 |
| Day Cell, no entries | dashed outline | 1.25:1 | unchanged, the absence of the badge and the name carry it | n/a |
| Range zone | progress/range fill | 1.46:1 | fill kept; goal marks 7.62:1 and the goal text ("Range 250–320 g") carry the meaning; an optional bound label is shown in the showcase | 7.62:1 |
| Limit zone | progress/limit-zone fill | 1.18:1 | same as range | 7.62:1 |

Rationale: the fills stay decorative. Each meaning has a boundary, marker or text that reaches 3:1 (non-text) or 4.5:1 (text). These items are listed in `contrast.test.ts`, so a change to them is noticed.

### Other measured findings

- Segment selected state: the Figma white pill on the brand-muted track is 1.21:1. Approved in the PR 5 review, every segmented control uses the outlined selected segment: a border/brand outline, 6.22:1 on the track. The selected option is also announced as a checked radio. The showcase shows the Figma pill beside it for comparison.
- Focus ring (`--border-focus`, 2 px, 2 px offset): at least 5.20:1 on every light surface.
- Status text: at least 6.77:1 on its own surface and on the card. Icons and borders: at least 3.14:1.
- Scrim: 40% Base Black, shown in the showcase's bottom sheet.

## Approved visual discrepancies (spec wins over Figma)

| Where | Figma | Code | Why |
|---|---|---|---|
| Food Row name | one line, truncated | wraps to two lines, then truncates; the full name is in `title` and the accessible name | spec |
| Nutrition details, More nutrients | "16 g" with "Unknown for 1 food" | "at least 16 g" with "Unknown for 1 food" | spec: partial sums show "at least" |
| Added sugars, all unknown | "—" | "unknown" | spec: all-missing shows "unknown"; "—" means no entries |
| Log rows vs Contribution Row | no ≈ on values, but ≈3 g in Contribution Row | the frame check follows each Figma frame | Figma inconsistency, to reconcile |
| Field outlines, Day Cell | see decision 4 | see decision 4 | decision 4 |
| Segment, selected | white pill only | white pill with a border/brand outline | PR 5 review: accessible selected state |
| Partial total whose known sum is 0 | not shown in Figma | "Incomplete data" with the missing-food count; the 0 lower bound is kept internally | PR 5 review (nutrition README, clarification 12) |
| Saved Meal Card values | calories and protein (sample) | calories when shown, plus up to two of the person's priority nutrients | PR 5 review |
| Status bar, home indicator | drawn in frames | not reproduced | device chrome |
| Progress trend chart, legend | in frame | not built | screen parts, Milestone 5 |

## Fonts and icons

- Figtree 400, 500, 600 and 700 (static) and Newsreader (variable, with optical sizing), as WOFF2 in `src/assets/fonts/`, with OFL licences. Icons are 18 inline Lucide SVGs. Package versions and SHA-256 hashes are in `src/assets/PROVENANCE.md`.
- Font check: the Newsreader display titles ("Progress", "Your nutrients") and the Figtree UI text were compared visually with the Figma frames at 393 px: glyph shapes, weights and line breaks match. Newsreader uses the variable optical-size build because Figma renders the optical-size axis. An end-to-end test confirms that every font loads from the app's own files, with no request to another host.

## Responsiveness and text size

- End-to-end tests: no horizontal overflow at 320, 360, 393 and 430 px, or at 200% text size. Controls are at least 44×44 px. Focus is visible. The bottom sheet keeps focus inside, scrolls its body, closes on Escape and returns focus. Calorie visibility removes every calorie value and label.
- Automated checks are supporting evidence, not proof of full WCAG conformance.

## Additional component candidates (not built)

These come from approved V1 functionality without a Figma frame. Each will be proposed when its screen is built:
- an option list row inside sheets (meal, unit and date pickers);
- a Switch for calorie visibility in Profile;
- a month calendar grid (reuses Day Cell);
- the trend chart (plain SVG, Milestone 5).
