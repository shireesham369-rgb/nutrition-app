# V2 milestone 2a: Today layouts

393 CSS px viewport, deviceScaleFactor 2, Chromium, demo data. Files 1 to 7 show Options A, B and C side by side; files d-1 to d-11 show C, D1 and D2. There is
no Figma frame for Today: all are built from the components of the Home and Log frames. Made with
`npm run build && npm run build:pr-sim && V2_LAYOUT_SCREENSHOTS=1 npx playwright test today-layouts`.

- **Option A:** core nutrition, Additional nutrients, meal cards.
- **Option B:** core nutrition, meal cards, Additional nutrients.
- **Option C:** core and Additional nutrients in one card, then meal cards. The approved grouping.
- **Option D1:** as C, with calories as a ring, and protein, carbs and fat in three columns.
- **Option D2:** as D1, with calories as a large number over a full-width bar.

| File | State |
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
| `d-11-fiber-by-goal.png` | D1 and D2 with fiber shown by goal only (proposed, not approved) |

These are layouts only. Buttons say what they will do; nothing is saved.
