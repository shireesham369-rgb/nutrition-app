# V2 milestone 1 review screenshots

393 CSS px viewport, deviceScaleFactor 2, Chromium. Made with `V2_SCREENSHOTS=1 npx playwright test upgrade flows
--project chromium` from made-up V1 data. Screens 1 to 10 and 20 are new and have no Figma frame: they are built from the
existing message screen, Card, DataNote and Button. Of the V1 screens, only 17 to 19 changed.

| File | State |
|---|---|
| `01-update-offer.png` | V1 data found and checked: the backup is offered first |
| `02-backup-download-started.png` | Backup downloading (Safari, Firefox: the browser does not confirm the file) |
| `03-backup-saved.png` | Backup confirmed saved (Chrome's save dialog) |
| `04-opening-a-large-log.png` | Checking the data takes more than a second |
| `05-updating.png` | The update is running |
| `06-update-stopped.png` | The update could not finish, for example because the device is full: nothing changed |
| `07-damaged-data.png` | Damaged V1 data: nothing is changed, and a copy can be saved |
| `08-damaged-data-copy-started.png` | After saving that copy |
| `09-changed-in-another-tab.png` | The data changed after the check: a new backup is offered |
| `10-no-backup-possible.png` | No restorable backup can be made (dates ahead of the clock; over 50 MB is similar) |
| `11-old-tab-after-an-update.png` | Another tab was still open during an update |
| `12-older-version-opened.png` | An older version meets newer data |
| `13-restore-v1-backup.png` | Restoring a V1 backup in Profile |
| `14-log-after-update.png` | Log after the update (Figma "Log") |
| `15-my-menu-after-update.png` | My Menu after the update (Figma "My Menu") |
| `16-goals-and-targets-after-update.png` | Profile after the update, full length (no Figma frame) |
| `17-progress-month.png` | Month, opened by tapping the tab (Figma "Progress") |
| `18-food-details-yesterday.png` | The whole date in Food details (Figma "Food details") |
| `19-paneer-explained.png` | Why paneer's values are unknown |
| `20-update-offer-single-day.png` | The update summary when all entries are on one day |
