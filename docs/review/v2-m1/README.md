# V2 milestone 1 review screenshots

393 CSS px viewport, deviceScaleFactor 2, Chromium. Made with `V2_SCREENSHOTS=1 npx playwright test upgrade
--project chromium` from made-up V1 data. The update screen is new and has no Figma frame; it is built from the
existing message screen, Card, DataNote and Button. Every other screen is unchanged from V1, which the visual
comparisons with the V1 baselines confirm.

| File | Shows |
|---|---|
| `1-update-offer.png` | The backup offered before V1 data is updated |
| `2-backup-download-started.png` | After saving the backup |
| `3-log-after-update.png` | Log (Figma "Log") after the update, with V1's renamed meals. The tab bar appears mid-page because the capture is full length |
| `4-update-refused.png` | Damaged V1 data: the update is refused and the data kept |
| `5-restore-v1-backup.png` | Restoring a V1 backup in Profile |
