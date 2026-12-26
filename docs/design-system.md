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

| `--surface-nutrition-start`, `-middle`, `-end` | Halfway between Primary Soft and Muted (`#DCE2CD`), Primary Muted, Primary Subtle | Today layout C3 (26 Dec 2026) |

### Nutrient colours (approved with Today layout C3, 26 Dec 2026)

`src/tokens/nutrients.css` holds the only colour values that are not in the Figma snapshot, in the same Brand, Alias and Mapped layers. Every screen uses these instead of the Figma `--progress-calories`, `--progress-carbs`, `--progress-protein` and `--progress-fat`, which stay as they are in Figma.

| Token | Fill | `-track` | Contrast |
|---|---|---|---|
| `--nutrient-calories` | olive 700 | olive 200 | tested at 3:1 or more |
| `--nutrient-carbs` | `#A3773A` | `#F2E9DA` | 3.31:1 |
| `--nutrient-protein` | `#78864B` | `#E7EBDB` | 3.25:1 |
| `--nutrient-fat` | `#AF6E56` | `#F4E5DE` | 3.29:1 |

Colour never carries meaning alone: every bar has its name, amount and target in text.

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
| Progress trend chart, legend | solid bars, Logged / No entries legend | solid bars for complete days, dashed outlined bars for "at least" days, a "?" mark for unknown days and a dashed stub for days with no entries; the legend adds "At least" and "Unknown" when the chart shows them | spec: unknown is never 0, incomplete stays distinct (approved M5 plan, 19 Dec) |
| My Menu list label | "N meals · Recently used" | "N meals · Last edited" | the list is ordered by last edit (a meal's use is not traceable from its logged foods yet); short enough to keep Create meal on the same row at 393 px |
| Food Details summary | "Today after adding" | "Today after adding", or "Wed, 16 Dec after adding" when logging to a past date | approved M5 refinement: the preview uses the selected date |
| Food search section label | "Recent and frequent foods" | "Recent in [Meal]" (foods logged in this meal in the last 30 days), then "Recent" | spec "History-based ordering" (M6) |
| Food search, after the first add | no footer | Action Bar with "[n] added" and Done; X stays as drawn | spec "Logging session" (M6 decision 1) |
| Food search, Repeat | not drawn | a text Food Row at the top for the session's meal: "Repeat [Meal] from [day]", "[n] foods · review before adding" | spec "Repeat a previous meal" (M6) |
| Log, empty meal card | header only | header plus a tertiary "Repeat [Meal] from [day]" button when an earlier meal in that slot exists (empty cards only) | spec empty-state table (M6 decision 3) |
| Food Row note, Food details, review sheets | not drawn | "Already logged in [Meal]" caption, and the action reads "Add again" | spec "Duplicates" (M6) |
| Focus card copy | sample sentence | factual sentences from the approved Focus rules (targets, limits and ranges handled apart; no percentage or meal comparison when data is incomplete) | approved M5 refinement, 19 Dec |
| Profile, Data on this device (no frame) | not drawn | "Offline", "Install" and "Storage" labels (Caption Strong), each with a Data Note: offline status (success, info or warning tone), install help per browser, Safari's storage note and the persistence button's benefit | M7 decisions D2 and D3, safeguards 1 and 2 |
| Toast, ready offline (no frame) | not drawn | a plain toast, "Ready offline. The app now works without a connection.", shown once and only when no other toast is showing | M7 decision D2 |
| Screen content under toasts | not drawn | while a toast shows, the content gets extra bottom space equal to the toast, and focused controls scroll clear of it | WCAG 2.2, 2.4.11 (M7) |
| App icon (no frame) | not drawn | capital N in Newsreader 500, colour `--text-on-brand`, on `--surface-hero`; maskable version inside the safe circle | M7 decision D1 (existing tokens only) |

## Fonts and icons

- Figtree 400, 500, 600 and 700 (static) and Newsreader (variable, with optical sizing), as WOFF2 in `src/assets/fonts/`, with OFL licences. Icons are 18 inline Lucide SVGs. Package versions and SHA-256 hashes are in `src/assets/PROVENANCE.md`.
- Font check: the Newsreader display titles ("Progress", "Your nutrients") and the Figtree UI text were compared visually with the Figma frames at 393 px: glyph shapes, weights and line breaks match. Newsreader uses the variable optical-size build because Figma renders the optical-size axis. An end-to-end test confirms that every font loads from the app's own files, with no request to another host.

## Responsiveness and text size

- End-to-end tests: no horizontal overflow at 320, 360, 393 and 430 px, or at 200% text size. Controls are at least 44×44 px. Focus is visible. The bottom sheet keeps focus inside, scrolls its body, closes on Escape and returns focus. Calorie visibility removes every calorie value and label.
- Automated checks are supporting evidence, not proof of full WCAG conformance.

## Code-only components (approved in the Milestone 5 plan, 19 Dec)

These come from approved V1 functionality without a Figma frame, and are built only from existing tokens:
- `OptionRow`: an option row inside sheets (meal, unit and goal pickers);
- `Switch`: calorie visibility in onboarding and Profile;
- `MonthCalendar`: the month grid, reusing Day Cell (Progress month view and the date picker). In Today's calendar the chosen day has a ring, today a dot (`--size-today-dot`) and days with food the check badge;
- `DayLegend`: Logged / No entries, plus the trend chart's At least and Unknown marks;
- `TrendChart`: plain SVG; days with unknown values or no entries never draw as 0.

Added with Today layout C3 (26 Dec 2026):
- `DateHeader`: the title, the date between its two arrows as one group, and Profile. The date, with a small chevron, opens the calendar right below it. The 44 px targets touch but never overlap;
- `Popover`: a card right below the control that opened it, over the page and not dimmed. It closes on a tap outside, the control again, Escape, Back, or when Tab moves on, and hands over to a Bottom Sheet where it has too little room (under 360 px wide, above 150% text, or a low window);
- `CalorieRing`: consumed, what remains, and the target or range. Without a target, the amount alone;
- `MacroCards`: carbs, protein and fat, each with its own colour;
- `InsightCard`: one insight in soft apricot, quieter than Focus card;
- `AddButton`: beside the three tabs on every tab screen;
- Five Lucide icons for meals: egg-fried, salad, soup, apple, and utensils for meals the person adds.

## Approved specification clarifications (product owner, 19 Dec 2026)

- **Milestone 6 sheets and states** have no Figma frame and are built from existing components only: the Repeat review sheet (the saved meal review rows in a Bottom Sheet, with "Updated since [date]", "Values from [date]" and "Choose a portion" captions), the error toast with Try again (Toast with action), and the review sheets' Action Bar summary naming every excluded food.

- **Onboarding is optional throughout.** Every step has Skip, and "Skip for now" on the first step finishes onboarding with no goal, no nutrients, no targets and calories shown. The spec lists the steps of flow K but does not say whether they are required; this is a gap, not a conflict. Home, Nutrition Details and Progress stay useful with no priorities or targets.
- **Calorie visibility is the last onboarding step** (flow K), on by default.
- **Preview sample data** exists only in pull request previews, in that preview's own database (`nutrition-app-preview-pr-N`), and asks before replacing data there. Production never offers it.
