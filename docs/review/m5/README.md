# Milestone 5 visual review

Screenshots of the real app at a **393 CSS px viewport, deviceScaleFactor 2**, taken with Playwright from the pull request preview build, with the preview-only sample week loaded (or a fresh database where the state needs one). Each page is captured at its full height with the viewport stretched to fit, so the tab bar and action bars sit at the bottom as on a phone.

The `compare-*.png` images put a read-only export of the frozen Figma frame (left, exported at 1x and scaled to 2x) beside the app (right). Figma was not changed. Device chrome (status bar, home indicator) is drawn in Figma and not reproduced. Sample values differ from the Figma sample text because the app uses real USDA records: names are the USDA names (two lines, then truncated with the full name on hover and in the accessible name) and values are the database values. The salad is an estimated portion, so day totals carry ≈.

## The nine Figma frames

| Figma frame | Node | Comparison | App screenshot |
|---|---|---|---|
| Home / Default — partially logged | 2039:345 | [compare-home-default.png](compare-home-default.png) | [frame-home-default.png](frame-home-default.png) |
| Home / Empty — no foods logged | 2039:509 | [compare-home-empty.png](compare-home-empty.png) | [frame-home-empty.png](frame-home-empty.png) |
| Log / Daily diary — populated | 2061:613 | [compare-log.png](compare-log.png) | [log-yesterday-full-day.png](log-yesterday-full-day.png), [frame-log-today.png](frame-log-today.png) |
| Log food / Search and select — recent | 2061:971 | [compare-food-search.png](compare-food-search.png) | [frame-food-search.png](frame-food-search.png) |
| Log food / Food details and portion | 2061:1261 | [compare-food-details.png](compare-food-details.png) | [frame-food-details.png](frame-food-details.png) |
| My Menu / Saved meals library | 2062:947 | [compare-my-menu.png](compare-my-menu.png) | [frame-my-menu.png](frame-my-menu.png) |
| My Menu / Create meal | 2062:1258 | [compare-create-meal.png](compare-create-meal.png) | [frame-create-meal.png](frame-create-meal.png) (Save as meal from a logged dinner), [create-meal-empty.png](create-meal-empty.png) |
| Home / Nutrition details — protein selected | 2063:1131 | [compare-nutrition-details.png](compare-nutrition-details.png) | [frame-nutrition-details.png](frame-nutrition-details.png) |
| Progress / Week — partial history | 2063:1550 | [compare-progress.png](compare-progress.png) | [frame-progress.png](frame-progress.png) |

Differences from the frames are listed in `docs/design-system.md` under "Approved visual discrepancies".

## Supporting screens and states (no Figma frame; built from existing components and tokens)

| Screen or state | Closest frame pattern | Screenshot |
|---|---|---|
| Onboarding, steps 1 to 4 | Create meal (form) | [1](onboarding-1-goal.png), [2](onboarding-2-nutrients.png), [3](onboarding-3-targets.png), [4](onboarding-4-calories.png) |
| Home with no priorities (onboarding skipped) | Home / Empty | [home-no-priorities.png](home-no-priorities.png) |
| Home and Progress with calories hidden | Home, Progress | [home-calories-hidden.png](home-calories-hidden.png), [progress-calories-hidden.png](progress-calories-hidden.png) |
| Food search: no history, results, no match, My Menu | Food search | [no history](food-search-no-history.png), [results](food-search-results.png), [no match](food-search-no-match.png), [My Menu](food-search-my-menu.png) |
| Food details on a past date | Food details | [food-details-past-date.png](food-details-past-date.png) |
| Sheets: meal, date, unit pickers; saved meal review; entry edit; delete all | Bottom Sheet | [meal](sheet-meal-picker.png), [date](sheet-date-picker.png), [unit](sheet-unit-picker.png), [saved meal](sheet-saved-meal-review.png), [entry edit](sheet-entry-edit.png), [delete all](sheet-delete-all.png) |
| Toast with Undo after a delete | Toast | [toast-entry-deleted-undo.png](toast-entry-deleted-undo.png) |
| My Menu custom foods, archived (empty) | My Menu | [my-menu-custom-foods.png](my-menu-custom-foods.png), [archived-empty.png](archived-empty.png) |
| Recipe builder, custom food form | Create meal | [recipe-builder.png](recipe-builder.png), [custom-food-form.png](custom-food-form.png) |
| Progress month, Progress with no entries | Progress | [progress-month.png](progress-month.png), [progress-no-entries.png](progress-no-entries.png) |
| Profile and settings (preview build, with Load sample data) | Create meal (form) | [profile.png](profile.png) |
