# V2 milestone 2a: Today layouts

393 CSS px viewport, deviceScaleFactor 2, Chromium, demo data. The `d2-` files show the current design. The others are earlier rounds, kept as they were reviewed on 23 Dec 2026: files 1 to 7 compare Options A, B and C, and files d-1 to d-11 compare C, D1 and D2. There is
no Figma frame for Today: all are built from the components of the Home and Log frames. The `d2-` files are made with
`npm run build && npm run build:pr-sim && V2_LAYOUT_SCREENSHOTS=1 npx playwright test today-layouts`.

- **Option A:** core nutrition, Additional nutrients, meal cards.
- **Option B:** core nutrition, meal cards, Additional nutrients.
- **Option C:** core and Additional nutrients in one card, then meal cards. The approved grouping.
- **Option D1:** as C, with calories as a ring, and protein, carbs and fat in three columns.
- **Option D2:** as D1, with calories as a large number over a full-width bar. **Preferred (24 Dec 2026)**, with fiber moved into Additional nutrients.

| Current design (D2) | States |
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
