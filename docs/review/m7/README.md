# Milestone 7 visual review

Screenshots of the real app at a **393 CSS px viewport, deviceScaleFactor 2**, from the production build
(`M7_SCREENSHOTS=1 npx playwright test tests/e2e/m7-screenshots.spec.ts`). Figma was not opened or
changed. M7 adds no screen: every state is in the Profile "Data on this device" card (no Figma frame) or
a toast, built from existing components and Mapped tokens. Each addition is listed in
`docs/design-system.md` under "Approved visual discrepancies".

| State | Closest Figma frame | Screenshot |
|---|---|---|
| One-time "Ready offline" notice on Home | Home / Empty — no foods logged (2039:509), with a Toast | [home-ready-offline-notice.png](home-ready-offline-notice.png) |
| Ready offline | Data Note (success tone), Create meal form pattern | [profile-ready-offline.png](profile-ready-offline.png) |
| Preparing offline use | Data Note (info tone) | [profile-offline-preparing.png](profile-offline-preparing.png) |
| Offline not ready yet (caching interrupted) | Data Note (warning tone) | [profile-offline-not-ready.png](profile-offline-not-ready.png) |
| Offline not available (private window) | Data Note (info tone) | [profile-offline-unavailable.png](profile-offline-unavailable.png) |
| Install help with the browser's prompt (Chrome, Edge, Android) | Button (outline) | [profile-install-prompt.png](profile-install-prompt.png) |
| iPhone Safari: install steps, separate data, Safari storage note | Data Note | [profile-iphone-safari.png](profile-iphone-safari.png) |
| Installed iPhone app: separate data note | Data Note | [profile-iphone-installed.png](profile-iphone-installed.png) |
| The browser agreed to keep data | Data Note (success tone) | [profile-storage-kept.png](profile-storage-kept.png) |

The visual regression baselines for every screen are in `tests/e2e/visual.spec.ts-snapshots/`.

Added on 20 Dec (product owner request): the restore confirmation now names the year on the backup date and on both dates of
the logged range, including single-date backups. Shown with the 5-year test backup.

| State | Closest Figma frame | Screenshot |
|---|---|---|
| Restore confirmation with years in the date range | Bottom Sheet (no Figma frame for restore) | [sheet-restore-confirm-years.png](sheet-restore-confirm-years.png) |
