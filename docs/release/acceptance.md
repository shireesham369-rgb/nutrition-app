# V1 release acceptance (Milestone 7)

Every spec acceptance criterion, every Milestone 7 criterion and the earlier milestones' checks, each
traced to the test or check that proves it. Results are kept in three separate columns, because they are
different kinds of evidence (approved safeguard 6):

- **Chromium (cloud):** the suite run in the Claude cloud container, Chromium only.
- **Engines (CI):** the same suite in GitHub Actions in Chromium, Firefox and WebKit (Safari's engine), plus
  phone emulation (Pixel 7 in Chromium, iPhone 15 in WebKit). These are browser engines driven by
  Playwright on Linux, not the Safari, Chrome or Firefox apps, and not phones.
- **Devices:** your manual pass on real phones and browsers, with `device-checklist.md`. Nothing in this
  column is filled in until you run it. Results are the product owner's, 20 Dec 2026, on a **Google Pixel 9a
  (Chrome)** and an **iPhone 13 (Safari)**. Both passed installation, offline use, search (including rapid
  typing), logging, data persistence, small, 1-year and 5-year backup and restore, VoiceOver and TalkBack,
  large text, Progress and connectivity recovery. **Not recorded:** exact timings, and the OS and browser
  versions. Later the same day: Android browser-to-app data sharing, iPhone Safari-to-installed-app backup
  transfer, and smoke tests in desktop Chrome and Safari passed.

"Pass" means the named tests passed in that run. "Not run" is never counted as a pass.

## Spec acceptance criteria (V1 spec)

| # | Criterion | Proved by | Chromium (cloud) | Engines (CI) | Devices |
|---|---|---|---|---|---|
| 1 | No screen shows 0 for an unknown; partial totals read "at least" with a count | `src/nutrition/*.test.ts`; `screens.spec.ts` "a custom food with blank values gives at least totals, never 0" | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 2 | Editing or archiving a food, recipe or meal leaves past entries unchanged | `src/storage/menu.test.ts`; `compat.test.ts` | Pass (unit) | Pass (unit) | n/a |
| 3 | A rapid double tap on +, Add or Repeat creates one set of entries | `flows.spec.ts` "a rapid double tap…"; `entries.test.ts` | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 4 | Adding the same food twice on purpose creates two entries | `flows.spec.ts` "…adding again on purpose creates another" | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 5 | Undo removes exactly the entries that action created | `flows.spec.ts` Undo tests; `entries.test.ts` | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 6 | Done never creates, removes or marks anything | `flows.spec.ts` session tests; `session.test.ts` | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 7 | Search, saved meals and Repeat use the session's meal and date; no future dates | `screens.spec.ts` past and future date tests; `flows.spec.ts` | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 8 | Saved meals with any tags, or none, log into any meal | `screens.spec.ts` "a saved meal logs into a meal its tags do not name" | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 9 | Progress averages count logged days only, labelled "Average logged intake" | `screens.spec.ts` Progress tests; `Progress.test.tsx` | Pass | Pass | Pass (Pixel 9a Chrome, iPhone 13 Safari) (Progress) |
| 10 | Core logging works with an empty My Menu | `flows.spec.ts` "every flow but saved meals works with an empty My Menu" | Pass | Pass | Main flows passed on both phones; not checked as a separate step |
| 11 | Screens match the frozen Figma references | M5 and M6 visual approval; `visual.spec.ts` baselines (D4) | Pass | Chromium only | Approved by the product owner (20 Dec) |

## Milestone 7 criteria

| ID | Criterion | Proved by | Chromium (cloud) | Engines (CI) | Devices |
|---|---|---|---|---|---|
| M7-1 | After one online visit, everything works offline, after a reload and from a deep link | `offline.spec.ts` "after one online visit…", "repeat a previous meal offline" | Pass | Pass (WebKit: offline simulated by the server, see below) | Pass (Pixel 9a Chrome, iPhone 13 Safari) |
| M7-2 | Search works offline though never opened online | same test | Pass | Pass | Pass (Pixel 9a Chrome, iPhone 13 Safari) |
| M7-3 | "Ready offline" only after every file is confirmed cached | `offline.test.ts`; `OfflineStatus.test.tsx`; `offline.spec.ts` recovery tests | Pass | Unit: pass. Recovery E2E: Chromium only | Offline use and connectivity recovery passed on both; when caching completes cannot be observed on a phone |
| M7-4 | Private or unsupported modes say offline is not available | `offline.test.ts` (SecurityError, no service worker); `OfflineStatus.test.tsx` | Pass (unit) | Pass (unit) | Not run (Firefox private window on the checklist) |
| M7-5 | An update applies on the next open, with no prompt, no lost entries and no mixed versions | `offline.spec.ts` "a new version waits…"; `FoodData.test.ts` | Pass | Pass | After merge (needs a later deploy) |
| M7-6 | Production and preview workers, caches and databases never affect each other | `scope.test.ts`; `offline.spec.ts` preview test; `dbName.test.ts` | Pass | Pass | n/a |
| M7-7 | Installs from Chrome on Android and Safari on iPhone, full screen, data kept | `pwa.test.ts` manifest; devices | Manifest: pass | Manifest: pass | Pass on both: install, offline, Android app shares Chrome's data, iPhone Safari backup restored into the Home Screen app |
| M7-8 | Install help matches the browser and hides once installed | `install.test.ts`; review screenshots | Pass | Pass (unit) | Install passed on both (install help used); not checked as a separate step |
| M7-9 | Persistence only from the Profile button; Profile reports the browser's real answer | `OfflineStatus.test.tsx` (D3); `storage.spec.ts` persistence test | Pass | Pass | Pass (Pixel 9a Chrome, iPhone 13 Safari) |
| M7-10 | A full disk gives the out-of-space toast; nothing unsaved shown as saved | `offline.spec.ts` "a full disk…" (simulated); `storage.spec.ts` failed transaction | Pass | Pass | Not run (a full disk cannot be set up on a phone safely) |
| M7-11 | Storage suite passes in Firefox and WebKit; save versus download reported correctly | `storage.spec.ts`; `screens.spec.ts` export test | Pass (Chromium) | Pass (Firefox: prompt answered by a test setting, see below) | Save and download: backup export passed on both |
| M7-12 | Backup timings for 1 and 5 years on a mid-range Android and an iPhone | `device-checklist.md` section 5 | n/a | n/a | 1 and 5 years: export and restore pass on both. Timings not recorded; accepted as a V1 testing limitation |
| M7-13 | Performance budgets (D6) met at 4× CPU slowdown | `performance.spec.ts` (results below) | 9 of 9 met | Chromium only | Not measured on devices; accepted as a V1 testing limitation (20 Dec) |
| M7-14 | Full E2E suite passes in all three engines | CI | Chromium: pass | Pass: Chromium 81, Firefox 72, WebKit 72, Pixel 7 19, iPhone 15 16 (skips listed below) | n/a |
| M7-15 | axe finds no WCAG 2.2 AA violations on any screen, sheet or state | `screens.spec.ts` axe tests; `accessibility.spec.ts` | Pass | Pass | n/a |
| M7-16 | Logging works by keyboard alone with visible focus; sheets trap and return focus | `accessibility.spec.ts` keyboard and sheet tests | Pass (after two fixes) | Pass | Not run (no desktop keyboard pass) |
| M7-17 | 200% text and 320 px with no lost content; VoiceOver and TalkBack | `screens.spec.ts` overflow test; devices | Pass | Pass | Pass: VoiceOver, TalkBack and large text on both |
| M7-18 | Spec criteria and M0 to M6 criteria still pass | this file | See above | Pass | n/a |
| M7-19 | Screens match approved baselines, except the reviewed Profile additions | `visual.spec.ts` | Pass | Chromium only | Approved by the product owner (20 Dec) |
| M7-20 | No request to another site; production passes the live smoke test | `offline.spec.ts` network log; live smoke test after merge | Network log: pass | Pass | Production smoke test passed (20 Dec) |

## Earlier milestones

| Milestone | What is re-checked | Where |
|---|---|---|
| M0 skeleton | Build at the Pages base path, deep links through 404.html, preview paths | `skeleton.spec.ts` |
| M1 food data | Committed files reproduce from the USDA downloads | `npm run data:verify` in the Food data workflow (runs when data inputs change; not changed in M7) |
| M2 nutrition engine | Worked examples, unknowns, rounding | `src/nutrition/*.test.ts` |
| M3 storage | Snapshots, action ids, Undo, backup and restore, upgrades, real-browser storage | `src/storage/*.test.ts`, `storage.spec.ts` |
| M4 design system | Token layers, Mapped-only use, contrast, components | `src/tokens/*.test.ts`, `src/components/**`, `design-system.spec.ts` |
| M5 screens | Screens, flows A to M basics, axe, overflow | `screens.spec.ts`, screen tests, `visual.spec.ts` |
| M6 flows | M6-1 to M6-15 | `flows.spec.ts`, `src/app/*.test.ts` |

## Performance (Chromium, 4× CPU slowdown, measured 19 Dec 2026 in the cloud container)

| Measure | Result | Budget (D6) |
|---|---|---|
| First visit on slow 4G until the first screen is usable | 3.9 s | 5 s |
| Repeat launch to Home | 0.4 s | 2 s |
| Offline launch to Home | 0.2 s | 2 s |
| Search ready after opening it (food data read, checked and indexed) | 1.0 s | 3 s |
| Search results per keystroke (median of 12) | 59 ms | 100 ms |
| Home with 5 years of heavy use | 0.3 s | 1 s |
| Log with 5 years | 0.4 s | 1 s |
| Progress week with 5 years | 0.4 s | 1 s |
| Progress month with 5 years | 0.4 s | 1 s |

The test server sends files uncompressed; GitHub Pages compresses them, so the real first-visit download
is smaller. The offline cache holds 7.1 MB (22 files). A 4× slowdown of a desktop CPU stands in for a
mid-range phone; it is not a phone. Real phones are timed in `device-checklist.md`.

CI run for this table: GitHub Actions run 50557758456 on commit c8edda2 (260 passed, 51 skipped, 0 failed).
Skipped by design outside Chromium: the review-screenshot scripts (run on request), the recovery tests,
performance and visual comparison.

## Known limitations

- **Interrupted caching, missing files and low-storage recovery** are tested end to end in Chromium only,
  because Playwright can intercept a service worker's own requests only in Chromium. The logic is unit
  tested for every engine.
- **Updates on iPhone:** a new version applies once every window of the app is closed. iOS keeps a Home
  Screen app suspended in the background, so an update can wait until the app is swiped away or the
  phone restarts.
- **iPhone and iPad keep separate data** for Safari and for the Home Screen app (by design in WebKit:
  [WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)). The install help says so and points to
  backup and restore.
- **Persistent storage is best effort** in every browser. The app never says the data is permanent.
- **Offline in WebKit is simulated differently.** Playwright's offline switch in WebKit also fails pages the
  service worker answers from its cache, so in WebKit the test server drops the browser's connections
  instead. `navigator.onLine` stays true there, so WebKit's own offline signal is untested until the device
  pass (iPhone Safari and the Home Screen app, airplane mode).
- **Firefox's persistent-storage prompt** is answered "Allow" by Firefox test settings in CI, because headless
  it never answers. The real prompt, and the Profile text after "Not now", are on the device checklist.
- **Visual comparison is Chromium only**, against baselines of CI's own (text renders slightly wider there
  than in the Claude cloud; the cloud keeps its own copies).
- **WebKit search text race (found and fixed in M7):** in about 1 in 20 WebKit runs, text typed into
  Food search while its first results were still rendering was replaced by an empty field (the same field
  and session; the food data had loaded offline correctly). It was an app defect in the controlled search
  field, made visible by Playwright typing a whole query at once. The field now keeps what was typed and
  reports any text it missed (`SearchField.test.tsx`). Whether a person typing on an iPhone could hit it
  is on the device checklist (type quickly as search opens, offline and online).
- **Axe contrast checks wait for animations:** in one WebKit run, axe measured a toast's Undo button while
  the toast was still fading in. Axe now runs once animations have finished.
- **Quick-add repeat guard (owner decision, 20 Dec):** beyond the spec mechanism (disabled while pending,
  one action id per tap), a second tap on the same quick-add control within 500 ms of the last accepted
  one is ignored, because on a fast phone the first save can finish before a double tap's second tap.
  Other foods and Food details' Add are not affected; the same food adds again after the window.

## Final status (20 Dec 2026)

Automated: CI run on commit 42209eb passed in every engine (808 unit tests; 260 end-to-end passed,
0 failed, 51 skipped by design). Real devices: the main flows passed on a Pixel 9a and an iPhone 13.

### Before merge: resolved

1. **Visual approval:** the product owner approved the M7 visuals (20 Dec).
2. **Accepted as documented testing limitations for V1 (20 Dec):** device performance and backup timings
   were not measured (budgets met in emulation only); the test phones' OS and browser versions were not
   recorded; checks listed above as automated only (Chromium-only recovery tests, Firefox and Edge on the
   desktop, the one-time notice as a separate step) were not repeated by hand.
3. Desktop Chrome and Safari smoke tests, Android browser-to-app data sharing and the iPhone
   Safari-to-app backup transfer passed.

No pre-merge blocker is open. The product owner merges PR 8.

### After merge (separate from acceptance of this pull request)

1. Deploy runs after CI passes on `main`; then the **production smoke test** (M7-20), run by Claude:
   **passed** on 20 Dec (commit 2463afb).
2. On the production address: install and offline logging **passed** on the Pixel 9a and iPhone 13
   (20 Dec). The **update checks 4.1 and 4.2 are pending**: they need the next deployed version.
3. **Tag v1.0.0 and the GitHub release**, only on the product owner's go-ahead (D7).
4. If anything fails in production: `rollback.md`.

