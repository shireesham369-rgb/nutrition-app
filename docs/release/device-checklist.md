# Real-device checklist (Milestone 7, decision D8)

For the product owner, on devices you already have (approved: freely available devices only). Each line
gets Pass, Fail (with a note) or Not tested. Nothing here is filled in by automated tests: those results
are in `acceptance.md`, in their own columns.

Use the PR preview first (its own data, so production is not touched), then production after release:

- Preview: `https://shireesham369-rgb.github.io/nutrition-app/pr-preview/pr-8/`
- Production: `https://shireesham369-rgb.github.io/nutrition-app/`

Record each device as: model, OS version, browser and version.

**Results, 20 Dec 2026 (product owner):** Google Pixel 9a (Chrome) and iPhone 13 (Safari) passed
installation, offline use, search, logging, data persistence, 1-year and 5-year backup and restore,
screen readers, large text, Progress and connectivity recovery. OS and browser versions and exact timings
were not recorded, so the timing tables below stay empty. Rows marked "Pass (20 Dec)" were reported
individually in the first pass; the summary above covers the rest of sections 1, 2, 3, 5 and 7. Later on
20 Dec, 2.4 (Android app shares Chrome's data), 2.6 (Safari backup restored into the iPhone app) and
smoke tests in desktop Chrome and Safari passed. 1.1 was not reported separately. Section 4 (updates)
needs a later deploy. Unrecorded timings and versions are accepted as V1 testing limitations.

## 1. First visit and offline

| # | Step | Expect | iPhone Safari | Android Chrome | Desktop (any) |
|---|---|---|---|---|---|
| 1.1 | Open the address on Wi-Fi, skip onboarding, wait | "Ready offline. The app now works without a connection." appears once | | | |
| 1.2 | Profile → Data on this device | Offline note: "Ready offline…" | | | |
| 1.3 | Turn on airplane mode, close the tab, open the address again | The app opens | Pass (20 Dec) | Pass (20 Dec) |  |
| 1.4 | Offline: Log food, search "dal", add it; quick add it again; Done | Both entries on Home and Log | Pass (20 Dec) | Pass (20 Dec) |  |
| 1.5 | Offline: open Progress, then reload | Works | | | |
| 1.6 | Offline: Profile → Export backup | A file is saved or downloaded | | | |
| 1.7 | Turn airplane mode off | Nothing changes; no error | | | |
| 1.8 | Firefox private window (if you use Firefox) | Offline note says offline use isn't available in this mode | | | |

## 2. Install

| # | Step | Expect | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| 2.1 | Profile → Install help | iPhone: Share → Add to Home Screen steps. Android: an "Install app" button | Pass (20 Dec) | Pass (20 Dec) |
| 2.2 | Install the app | Icon (olive, white N) on the home screen, named "Nutrition" (preview: "Nutrition PR 8") | Pass (20 Dec) | Pass (20 Dec) |
| 2.3 | Open it from the home screen | Opens full screen at Home; status bar readable; tab bar above the home indicator | Pass (20 Dec) | Pass (20 Dec) |
| 2.4 | Android: are your browser entries there? | Yes, the same data as Chrome | n/a | |
| 2.5 | iPhone: are your Safari entries there? | No: the Home Screen app starts empty (WebKit keeps its data separate). Install help in the app says so | | n/a |
| 2.6 | iPhone: in Safari, Export backup; in the installed app, Restore from backup with that file | All entries, My Menu and settings appear in the installed app | | n/a |
| 2.7 | Installed app, airplane mode, close and reopen | Opens and logs offline | | |

## 3. Storage

| # | Step | Expect | iPhone Safari | Android Chrome |
|---|---|---|---|---|
| 3.1 | Profile → Storage | Usage and quota, or "The browser does not say…"; Safari shows the Safari note | | |
| 3.2 | Tap "Ask the browser to keep data" | The browser's answer is shown; it is never asked without a tap | Pass (20 Dec) | Pass (20 Dec) |

## 4. Updates (after a later change is deployed) — pending until the next version

| # | Step | Expect | iPhone | Android |
|---|---|---|---|---|
| 4.1 | Keep the app open while a new version deploys; keep logging | Nothing interrupts; entries save | | |
| 4.2 | Close every window of the app (iPhone: swipe it away), open again | New version; every entry still there | | |

## 5. Backup and restore timings (approved M3 criterion 2)

Use the preview's Profile → Load sample data, then Export backup and Restore, with a stopwatch. For the
1-year and 5-year sizes, use the generated files `test-backup-1-year.json` (5,475 entries, 6.4 MB) and
`test-backup-5-years.json` (27,375 entries, 31.8 MB): Profile → Restore from backup, time it, then Export
backup and time that. Use the preview, not production: restoring replaces all data. In Chromium on the
cloud machine they restore in 1.2 s and 3.3 s.

| Data | Device | Export (s) | Restore (s) | Notes |
|---|---|---|---|---|
| Sample week | iPhone Safari, Android Chrome | Pass (Android: a few seconds) | Pass | 20 Dec, small backup |
| 1 year (6.2 MB) | | | | |
| 5 years (31 MB) | | | | |

## 6. Speed (decision D6)

| # | Step | Budget | iPhone | Android |
|---|---|---|---|---|
| 6.1 | Reopen the installed app to Home | 2 s | | |
| 6.2 | Open Log food and type "rice" until results show | 3 s | | |
| 6.3 | Typing in search feels immediate | 0.1 s a key | | |
| 6.4 | Reload, open Log food and start typing "egg" at once, before results show (once online, once offline) | Every letter stays in the field and results match it | Pass (20 Dec) | Pass (20 Dec) |

## 7. Screen readers

| # | Step | Expect | VoiceOver (iPhone) | TalkBack (Android) |
|---|---|---|---|---|
| 7.1 | Home: swipe through | Headings, Log food and totals read in order; "at least" and "Estimated" are read | Pass (20 Dec) | Pass (20 Dec) |
| 7.2 | Log a food from search | Results, Add and "Added … with Undo" are announced | Pass (20 Dec) | Pass (20 Dec) |
| 7.3 | Open and close the entry edit sheet | Focus moves into the sheet and back to the entry | Pass (20 Dec) | Pass (20 Dec) |
| 7.4 | Profile → Data on this device | Offline, Install and Storage notes are read | Pass (20 Dec) | Pass (20 Dec) |
| 7.5 | Large text (Settings → Display → Text size, largest) | Nothing cut off | | |

## Not covered here

Older browser versions outside the supported set (D5), tablets other than your own, and paid device
clouds are not tested. Report them as untested in the release notes rather than as passes.
