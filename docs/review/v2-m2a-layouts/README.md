# V2 milestone 2a: two Today layouts

393 CSS px viewport, deviceScaleFactor 2, Chromium, demo data. Option A and Option B are side by side in each file. There is
no Figma frame for Today: both are built from the components of the Home and Log frames. Made with
`npm run build && npm run build:pr-sim && V2_LAYOUT_SCREENSHOTS=1 npx playwright test today-layouts`.

- **Option A:** core nutrition, Additional nutrients, meal cards.
- **Option B:** core nutrition, meal cards, Additional nutrients.

| File | State |
|---|---|
| `1-logged-first-view.png` | Food logged: what shows before scrolling, at 393 × 852 |
| `2-logged.png` | Food logged |
| `3-empty.png` | Nothing logged |
| `4-meal-open.png` | Lunch open |
| `5-past-day.png` | A past day, with a meal category the person made |
| `6-additional-open.png` | Additional nutrients open |

These are layouts only. Buttons say what they will do; nothing is saved.
