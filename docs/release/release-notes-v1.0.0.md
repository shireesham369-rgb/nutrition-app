# Nutrition app V1.0.0

The first public release: an offline-first web app that shows how everyday food choices relate to your
own nutrition goals. No account, no server, no AI; your data stays on your device.

## What it does

- Set a goal, choose the nutrients you follow, and optionally enter your own targets.
- Log food for today or past days from 12,700 USDA foods and 18 Indian reference recipes, with practical
  portions. Unknown values are never shown as zero.
- Reuse what you eat: quick add with your last portion, Recent in [Meal], saved meals, recipes, custom
  foods, and Repeat a previous meal. Undo instead of confirmations.
- See today's nutrition, contributions by meal and food, and week and month progress (logged days only).
- Works offline after the first visit, and installs to your home screen.
- Back up to a file and restore it, on the same or another device.

## Supported browsers (decision D5)

The latest two versions of Chrome, Edge, Firefox and Safari on a computer; Chrome on Android; Safari on
iOS 17 and later. Older browsers may work but are not tested.

## Tested

- Automated, in the cloud: Chromium. In GitHub Actions: Chromium, Firefox and WebKit, plus Pixel 7 and
  iPhone 15 emulation. See `acceptance.md` for each result.
- Real devices: a Google Pixel 9a (Chrome) and an iPhone 13 (Safari) passed the main flows, including
  install, offline use, backup and restore of up to five years of logs, VoiceOver, TalkBack and large text.
  Desktop Chrome and Safari passed a smoke test. Exact timings and OS versions were not recorded.
- Production (20 Dec 2026): the live smoke test passed, and installation and offline logging passed on
  the Pixel 9a and iPhone 13 at the production address.

## Known limitations

- On iPhone and iPad, the Home Screen app keeps its own data, separate from Safari. Move data with a
  backup and restore.
- Browsers may remove site data when a device runs low on space, and Safari may remove data from sites
  not used for a while. Asking the browser to keep data, and installing the app, make this less likely,
  but nothing guarantees it. Keep a backup.
- A new version applies once every window of the app is closed.
- Recovery from interrupted caching and low storage is tested end to end in Chromium only.
- Not in V1: barcode, photo, voice and natural-language logging; AI coaching; meal planning; check-ins;
  nested recipes; automatic tags.

## Pending checks

- **Updates (device checklist 4.1 and 4.2):** keeping the app open while a new version deploys, then
  closing every window and reopening. These need the next deployed version and are pending. The update
  behaviour is tested automatically in Chromium, Firefox and WebKit.

## Data sources

USDA FoodData Central: SR Legacy (2018-04), FNDDS 2021–2023 and FPED 2021–2023, public domain.
