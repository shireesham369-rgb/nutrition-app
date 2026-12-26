# V2 milestone 2a: Today layouts

393 CSS px viewport, deviceScaleFactor 2, Chromium, demo data. The `c3-` files show the layout approved on 26 Dec 2026, before its two final refinements (date navigation and Additional nutrients), which are in the working screen: see `../v2-m2a/`. The `c2-` and `d2-` files show the rounds before it. The others are earlier rounds, kept as they were reviewed on 23 Dec 2026: files 1 to 7 compare Options A, B and C, and files d-1 to d-11 compare C, D1 and D2. There is
no Figma frame for Today: all are built from the components of the Home and Log frames. The `c3-` files are made with
`npm run build && npm run build:pr-sim && V2_LAYOUT_SCREENSHOTS=1 npx playwright test today-layouts`.

- **Option A:** core nutrition, Additional nutrients, meal cards.
- **Option B:** core nutrition, meal cards, Additional nutrients.
- **Option C:** core and Additional nutrients in one card, then meal cards. The approved grouping.
- **Option D1:** as C, with calories as a ring, and protein, carbs and fat in three columns.
- **Option D2:** as D1, with calories as a large number over a full-width bar. Built as the working screen on 24 Dec 2026, then replaced by C3, with fiber moved into Additional nutrients.
- **Option C2:** the refined Option C. One olive header holds the date, a calorie gauge, three macro cards and Additional nutrients. Compact meal cards follow.

- **Option C3:** a calmer C2. **Approved and built as the working screen (26 Dec 2026).** A sage gradient fades into the page, sections have more room, and a collapsed meal shows only its calories.

| Option C3 | States |
|---|---|
| `c3-1-first-view.png` | Before scrolling: populated, empty, calories hidden |
| `c3-2-meals.png` | The whole page, an expanded meal, and all nutrients of that meal |
| `c3-3-nutrients.png` | Additional nutrients expanded, incomplete data, no targets |
| `c3-4-days-and-targets.png` | Historical date, custom meals, range and target reached, above limits |
| `c3-5-text-and-sizes.png` | Larger text (150%), 360 px and 320 px wide |
| `c3-6-background.png` | Warm white page, or neutral |
| `c3-7-gradient-before-after.png` | The gradient before and after it was deepened |

### Proposed with C3, approved 26 Dec 2026

Built with these final names: `--nutrient-*` for the colors (the Figma `--progress-*` tokens are frozen), `CalorieRing`, `MacroCards`, `InsightCard`, `AddButton` and five icons. See `docs/design-system.md`.

**Gradient**, top to bottom behind the nutrition section. Deepened on 26 Dec 2026 at the product owner's request. The first stop is a mix of two palette colours, and the others are palette colours:

| Stop | Color | Proposed token |
|---|---|---|
| 0% | halfway between olive 100 and 200, `#DCE2CD` | `--surface-nutrition-start` |
| 45% | olive 100, `#E7EBDC` | `--surface-nutrition-middle` |
| 75% | olive 50, `#F4F6EF` | `--surface-nutrition-end` |
| 100% | the page, `#FCF5F0` | `--surface-page` (exists) |

**Nutrient colors:** the darker set. Carbs `#A3773A` on `#F2E9DA` (3.31:1), protein `#78864B` on `#E7EBDB` (3.25:1), fat `#AF6E56` on `#F4E5DE` (3.29:1).
They would become `--progress-carbs`, `--progress-protein`, `--progress-fat` and their `-track` names. The new hexes also need Brand and Alias entries.

**Calorie ring:** olive 700 on olive 200, so `--progress-calories` would move from olive 900 to olive 700, with a new `--progress-ring-track`.

**Components:** `CalorieGauge`, `MacroCard`, `MealIcon`, `AddButton`, and a smaller `FocusCard` variant.

**Two words added to macro cards**, because the numbers alone would mislead: "limit" for an upper limit and "at least" for a partial total. A card also says "Above limit" or "Above range" once that happens.

| Option C2 | States |
|---|---|
| `c2-1-first-view.png` | Before scrolling: populated, empty, calories hidden |
| `c2-2-days-and-meals.png` | Expanded meal, historical date, custom meal categories |
| `c2-3-nutrients.png` | Additional nutrients expanded, estimated and incomplete values, no targets |
| `c2-4-targets-and-text.png` | In range and reached, above limits, larger text (150%) |
| `c2-5-choices.png` | Add beside the tabs, floating Add, olive bars only |
| `c2-6-colors.png` | The nutrient color proposal, and both sets on Today |

### Proposed with C2, not approved

**Nutrient colors.** No existing token gives carbs a gold. Olive 500 is close to the proposed protein color. A bar needs 3:1 against its track:

| | As proposed | On its track | Slightly darker | On its track |
|---|---|---|---|---|
| Carbs | `#B58A4E` on `#F2E9DA` | 2.59 | `#A3773A` | 3.31 |
| Protein | `#78864B` on `#E7EBDB` | 3.25 | unchanged | 3.25 |
| Fat | `#BD8069` on `#F4E5DE` | 2.65 | `#AF6E56` | 3.29 |

If approved, `--progress-carbs`, `--progress-protein` and `--progress-fat` take the new fills, so Today, Nutrition details and Progress match.
New mapped tokens: `--progress-carbs-track`, `--progress-protein-track`, `--progress-fat-track`, and `--progress-ring-track` (the existing olive 300).

**Components.** `CalorieGauge`, `MacroCard`, `MealIcon` (four Lucide outlines and a fork and knife for custom meals) and `AddButton`. The other parts reuse existing components.

**Known trade-offs.** A macro card shows "22/80 g" for a target and a limit alike. The difference is in the details and for screen readers, and a card says "Above limit" once it is passed.
The floating Add button covers part of a meal card until the page scrolls. The one beside the tabs never does.

| Option D2 | States |
|---|---|
| `d2-1-first-view.png` | Before scrolling: food logged, nothing logged, calories hidden |
| `d2-2-additional.png` | Additional nutrients closed, open, and open with calories hidden |
| `d2-3-days.png` | Nothing logged, Lunch open, a past day |
| `d2-4-incomplete-values.png` | Partly known and unknown values, and no targets |
| `d2-5-targets.png` | Below targets, reached and in range, above limits |
| `d2-6-meal-cards.png` | Meal cards with fiber, or with fat, as the last value (open question) |

| Earlier rounds | State |
|---|---|
| `1-logged-first-view.png` | Food logged: what shows before scrolling, at 393 × 852 |
| `2-logged.png` | Food logged |
| `3-empty.png` | Nothing logged |
| `4-meal-open.png` | Lunch open |
| `5-past-day.png` | A past day, with a meal category the person made |
| `6-additional-open.png` | Additional nutrients open |
| `7-calories-hidden.png` | Calories hidden, Additional nutrients open |
| `d-1-first-view.png` | Food logged: what shows before scrolling |
| `d-2-meal-open.png` | Lunch open |
| `d-3-empty.png` | Nothing logged |
| `d-4-past-day.png` | A past day, with a meal category the person made |
| `d-5-additional-open.png` | Additional nutrients open |
| `d-6-calories-hidden.png` | Calories hidden |
| `d-7-no-targets.png` | No targets set |
| `d-8-partly-known.png` | Partly known and unknown values |
| `d-9-in-range.png` | Targets reached and in range |
| `d-10-over-limit.png` | Above a limit and a range |
| `d-11-fiber-by-goal.png` | D1 and D2 with fiber shown by goal only (an earlier proposal) |

These are layouts only. Buttons say what they will do; nothing is saved.
