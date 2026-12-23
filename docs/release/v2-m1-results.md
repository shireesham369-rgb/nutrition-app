# V2 milestone 1: results

Closed on 23 Dec 2026, when the product owner approved merging pull request 10 into `v2`. The live V1 app is unchanged.

## Real phones

Passed on Android and iPhone, tested by the product owner. What was covered is in `v2-m1-device-checklist.md`.

## Automated tests

| Run | Passed | Skipped | Failed |
|---|---|---|---|
| Unit tests | 1,060 | 0 | 0 |
| Browser tests: Chromium, Firefox, WebKit, emulated Pixel 7 and iPhone 15 | 374 | 51 | 0 |

### The 51 skipped tests

None is a failure, and none hides a check that has not run: all but the screenshot generators run in Chromium.

| Skipped | What | Why |
|---|---|---|
| 30 | 10 screenshot generators, in 3 browsers | They make review images and run only on request |
| 9 | 3 offline recovery tests, in Firefox, WebKit and the emulated iPhone | Playwright can intercept a service worker's requests only in Chromium |
| 4 | 2 speed tests, in Firefox and WebKit | Slowing the processor needs Chromium |
| 8 | 4 visual comparisons, in Firefox and WebKit | The reference images are Chromium renders |

What this leaves open: offline recovery, speed and appearance in Safari and Firefox are not automated. Milestone 6 checks them by hand.

### Search typing speed varies

The budget is 100 ms from a key press to results, in Chromium with a slowed processor.

| Run | Result |
|---|---|
| 22 Dec, full suite | 75 ms |
| 23 Dec, full suite, with the five-year tests running alongside | **102 ms, over budget** |
| 23 Dec, speed tests alone | 57 ms |

The slow result came while the five-year tests were loading the same computer, so load is the likely cause; that is inferred, not proven. The speed test reports a missed budget and does not fail the run. Follow-up, before search changes in milestone 4a: run the speed tests on their own, several times, and compare the middle result.

## Known limits carried forward

- Damaged V1 data can be saved as a copy but not repaired yet (addition A1, required before release).
- V1 cannot open data that V2 has updated. The backup made before the update can be restored in both.
- Paneer keeps 27 unknown values until a source is approved (addition A6).
- The Month tab bug stays in the live V1 app until V2 is released.
