# Milestone 6 visual review

Screenshots of the real app at a **393 CSS px viewport, deviceScaleFactor 2**, taken with Playwright from the production or pull request preview build (`M6_SCREENSHOTS=1 npx playwright test tests/e2e/m6-screenshots.spec.ts`). Full-page shots stretch the viewport to the page height, so the tab bar and action bars sit at the bottom as on a phone. Figma was not opened or changed.

M6 adds no new screen. Every state below is built from existing components and Mapped tokens only; each difference from a frame is listed in `docs/design-system.md` under "Approved visual discrepancies".

| State | Closest Figma frame | Screenshot |
|---|---|---|
| Log, empty meal cards with Repeat (sample day) | Log / Daily diary — populated (2061:613) | [log-empty-meals-repeat.png](log-empty-meals-repeat.png) |
| Food search: Repeat row, Recent in Dinner, then Recent | Log food / Search and select — recent (2061:971) | [search-repeat-recent-in-meal.png](search-repeat-recent-in-meal.png) |
| Food search after a quick add: toast with Undo, "1 added" and Done | Log food / Search and select — recent (2061:971), Action Bar from Food details (2061:1261) | [search-session-counter-done.png](search-session-counter-done.png) |
| Food search, full page: "Already logged in Dinner" | Log food / Search and select — recent (2061:971) | [search-session-already-logged.png](search-session-already-logged.png) |
| Repeat review sheet | Create meal rows (2062:1258) in a Bottom Sheet | [sheet-repeat-review.png](sheet-repeat-review.png) |
| Repeat review notes: Updated since, Values from, Choose a portion (seeded directly in the test database for this shot) | Create meal rows (2062:1258) in a Bottom Sheet | [sheet-repeat-review-notes.png](sheet-repeat-review-notes.png) |
| Food details: "Already logged in Lunch", "Add again to Lunch" | Log food / Food details and portion (2061:1261) | [food-details-already-logged.png](food-details-already-logged.png) |
| Error toast with Try again (a simulated storage failure) | Toast | [toast-error-try-again.png](toast-error-try-again.png) |
