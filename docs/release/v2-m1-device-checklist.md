# V2 milestone 1: checklist for real phones

About 15 minutes per phone. Use the preview, which has its own data: the live app is never touched.
**Preview:** https://shireesham369-rgb.github.io/nutrition-app/pr-preview/pr-10/

## Results (23 Dec 2026): passed

**Android and iPhone, tested by the product owner.** All reported as passed:
- update from V1, backup and restore, damaged-data handling
- logging, editing, deleting, Undo, installing the app, offline use, large text
- VoiceOver on iPhone and TalkBack on Android
- the five rechecks of the Android findings (steps 21 to 25)
- five years of data, interrupted in the middle and recovered, on both phones: everything matched the V1 data (section 7)

Phone models, system versions and update times were not recorded. The full record, with the skipped tests, is in `v2-m1-results.md`.

Write down the phone, its system version and the browser. Mark each step Pass, Fail (with a note) or Not tested.

**Before you start:** in the live app, open Profile and tap Export backup. Keep that file on the phone.

## 1. Update from V1

Skip the setup, then open Profile and scroll to **Preview only**.

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 1 | Tap Try with my V1 backup and choose your file. Tap Replace with V1 data | "Update your saved data", with the right number of entries and dates | | |
| 2 | Tap Save backup | The file is saved or downloaded, and you can find it on the phone | | |
| 3 | Tap Update now | Home opens | | |
| 4 | Open Log and look at three days you remember, next to the live app | The same foods, amounts, meals and totals | | |
| 5 | Open My Menu | The same saved meals, recipes and custom foods | | |
| 6 | Open Profile | The same goal, nutrients, targets, meal names and calorie setting | | |
| 7 | Open Progress, week and month | The same averages as the live app; "at least" and "unknown" still appear where they did | | |
| 8 | Close the app fully and open it again | Your data opens at once; you are not asked to update again | | |

## 2. Backup and restore

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 9 | Profile, Delete all data. Then Restore from backup with the file from step 2 | Everything is back, as in steps 4 to 6 | | |
| 10 | Export a new backup, delete everything, restore it | Everything is back again | | |

## 3. Interrupted update

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 11 | Repeat step 1. Tap Update without a backup and swipe the app away at once | On opening again, either the update offer or your complete data. Never part of it | | |
| 12 | If you still have `test-backup-5-years.json`: repeat step 11 with it, so there is time to close the app in the middle | The same. Note how many seconds the check and the update take | | |

## 4. Damaged data

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 13 | Tap Try with damaged V1 data | "Your data was not updated", and that nothing was changed or deleted | | |
| 14 | Tap Save a copy | A file is saved or downloaded | | |
| 15 | Tap Check for a fix and try again | The same screen: the data is still there | | |
| 16 | Tap Preview only: start over. **Do not clear the site's data in the browser: that would delete your live app's data too** | The preview starts empty | | |

## 5. Everyday use

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 17 | Log a food, tap Undo, log it again, change its amount | Totals follow each change | | |
| 18 | Search for paneer and open it | Its nutrients say unknown, except fiber and added sugar (0); never 0 for the others | | |
| 19 | Turn on airplane mode, close and reopen the app, log a food | It works | | |
| 20 | Set the largest text size and repeat step 1 | Nothing is cut off on the update screen | | |

## 6. Recheck after the fixes

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 21 | Profile, Preview only: tap Try an interrupted update, Replace with V1 data, then Update without a backup. When the screen says the update is stopped halfway, close the app fully and open it again | "Update your saved data" again, with 15 entries: the V1 data is still there. Update once more and it finishes | | |
| 22 | Progress: tap Month, then the arrows, then Week | Each tap changes the view | | |
| 23 | Tap Try with my V1 backup and choose any other file, three times | One message, not three | | |
| 24 | Open a food and set its date to yesterday | The whole date, "Yesterday, ..." | | |
| 25 | Open paneer and scroll to the end | A note says why its values are unknown | | |

## 7. Five years of data

Made-up data, saved by the V1 code: 29,236 entries on 1,765 days from December 2021 to December 2026, with saved meals, recipes and custom foods. Everything stays in the preview. Have a connection for step 26 (a 4 MB download), and keep the screen on.

| # | Do this | You should see | iPhone | Android |
|---|---|---|---|---|
| 26 | Profile, Preview only: tap Interrupt five years of data, then Replace with V1 data | After up to a minute or two, "Update your saved data" with 29236 entries, 5 saved meals, 4 recipes, 6 custom foods | | |
| 27 | Tap Update without a backup. When the screen says the update is stopped halfway, close the app fully | | | |
| 28 | Open the app again | "Update your saved data" with the same numbers as in step 26: nothing was lost | | |
| 29 | Tap Update without a backup and wait. Note how many seconds it takes | Home opens | | |
| 30 | **Before you log anything:** Profile, Preview only, tap Check the five years of data | "Everything matches the V1 data": 29,236 of 29,236 entries and 1,765 of 1,765 days with the same totals | | |
| 31 | Progress, Month: tap the left arrow through a few months and the year change, then the right arrow back | The right month each time. The right arrow is off in the current month | | |
| 32 | Optional: tap Try with five years of data, update, and close the app after a few seconds, at a moment of your choice | On opening again: the update offer, or Home with complete data that passes step 30 | | |
