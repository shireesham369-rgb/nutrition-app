# On-device storage

All personal data lives in the browser's IndexedDB, through Dexie. Nothing leaves the device. Screens (later
milestones) call these functions; storage calls the nutrition engine (`src/nutrition/`) for snapshots, amounts,
dates and validation, and never the other way round. Import from `src/storage/index.ts`.

## Database schema (format 1)

Database `nutrition-app`, Dexie version 1 (IndexedDB version 10). Five tables, as approved:

| Table | Key | Indexes | Holds |
|---|---|---|---|
| `entries` | `id` | `actionId`, `date`, `[date+meal]`, `[meal+date]`, `[foodKey+createdAt]`, `createdAt` | One logged food: date, meal, amount, nutrition snapshot, `actionId`, `rev` |
| `menuItems` | `id` (`menu:<uuid>`) | `kind`, `[kind+status]`, `updatedAt` | Custom foods, recipes and saved meals, with `status` (active or archived) and `version` |
| `goals` | `id` (`current`) | | Goal, chosen nutrients, targets the person entered, `rev` |
| `settings` | `id` (`current`) | | Calorie visibility (on by default), meal slot names and times, onboarding done, `rev` |
| `meta` | `key` | | `state` (format, epoch, change counter, last confirmed backup) and `action:<id>` records |

The record types and their strict validators are in `records.ts`. Every write and every restore validates
first: unknown fields, wrong types, non-finite or negative numbers, inconsistent amounts, and nutrient values
whose number and status disagree are refused.

- `[date+meal]` reads a meal on a day. `[meal+date]` gives "Recent in [Meal]" and the Repeat source.
- `[foodKey+createdAt]` gives a food's last portion. `foodKey` equals `snapshot.source.id`.
- History is read from entries; nothing is stored twice.

### Nutrient states

Entries store the engine's snapshot unchanged: `value` is `null` for unknown and never 0; `status` is
`complete`, `partial` or `unknown`; `missing` counts the items without data; `estimated` stays separate.
A genuine 0 is valid data. Validation refuses an unknown stored as a number and a known value stored as `null`,
and the round-trip tests prove the states survive storage, reloads, backups and restores.

## Writes, duplicates and Undo

- **One transaction per action.** `writeTransaction` runs a write together with the session check and the
  change counter. Success is returned only after the transaction commits. Any error rolls everything back.
- **Action ids.** Each add or Repeat carries one `actionId`, made once per tap. A resubmission reuses it; a
  deliberate new add gets a new one. `addEntries` stores `action:<id>` in `meta` with a SHA-256 fingerprint of
  the payload (date, meal, items), the entry ids, a status and the time.
  - Same id, same payload: nothing is written. The result says `duplicate` with status `applied`, `undone` or
    `partly-deleted`, so a late retry never brings back undone or deleted entries.
  - Same id, different payload: refused (`ConflictingAction`).
  - Concurrent submissions run one after another inside IndexedDB; exactly one applies.
  - Action records are kept for 7 days (`ACTION_RETENTION_DAYS`) and pruned by `pruneActions` when the app opens.
- **Undo.** An add's Undo removes exactly that action's remaining entries and marks the action undone. A
  delete's Undo puts the same records back, and is refused if they already exist again.
- **Stale edits.** Entries carry `rev`, My Menu items `version`, goals and settings `rev`. An edit names the
  revision it read; if another tab saved a newer one, the edit is refused (`StaleEdit`) and nothing is overwritten.
- **Epoch.** `meta.state.epoch` changes on every restore and delete all. Every write and Undo token carries the
  epoch the screen read, so Undo actions and pending writes from before are refused (`StaleSession`).

## Schema versions and upgrades

- `SCHEMA` lists the indexes for each version and is never edited, only extended. `UPGRADES` holds pure
  per-record functions for each new version, shared by the database upgrade and by restoring an older backup.
- `meta.state.format` and the backup `format` follow the schema version (`FORMAT_VERSION`).
- **Newer data is refused by the app itself.** Verified (in `db.test.ts`): Dexie 4 opens a database whose
  installed version is higher than the declared one without an error. `openDatabase` therefore checks the
  installed IndexedDB version and `meta.state.format`, and refuses newer data (`VersionTooNew`) without changing it.
- **A failed upgrade keeps the old data.** IndexedDB aborts the whole version change, so the data and version
  stay as they were (`UpgradeFailed`); tested in Node and in Chromium.
- When another tab opens a newer version, this connection closes and `onVersionChange` tells the screen to reload.

## Backup, restore and delete all

**Backup file:** JSON with `app`, `format`, `exportedAt` (UTC), `appVersion` and `data` (`entries`,
`menuItems`, `goals`, `settings`). Action records and the epoch are not exported.

- `generateBackup` reads everything in one transaction, then validates its own output with the restore
  checks and the size limit. It never hands out a file the app could not restore (`BackupTooLarge`,
  `InvalidBackup`). It returns the text, size, file name, counts and the data stamp.
- **Generating is not saving.** `saveBackupFile` reports `saved` only when a save dialog confirms the write
  (File System Access). A download is reported as `download-started`, because browsers do not confirm that it
  finished. Only a confirmed save may be recorded, with `markBackupSaved`.
- `validateBackup` checks the size, JSON, app, format, every field and record, unique ids, numbers, nutrient
  states, dates and references, without writing. Older formats are upgraded in memory; newer ones are refused.
  It returns a preview: counts, date range and warnings.
- `restoreBackup` needs `confirmed: true` and the stamp (`epoch` and change counter) from the preview or the
  safety backup. If any data changed since, it is refused (`StaleRestore`). It replaces all five tables in
  one transaction; on any failure the original data stays. It creates a new epoch.
- `deleteAllData` needs `confirmed: true` and the stamp read by the confirmation screen. It clears all personal
  data in one transaction and resets goals and settings to first-run defaults (calorie visibility on,
  onboarding not done). The bundled food database is a static file and is not touched. It creates a new epoch.

The screens (Milestone 6) will offer a backup before restore and before delete all; the person may decline it.

**References in a backup:** entries never need their source item (snapshots are self-contained), so entries
whose custom food or recipe was deleted are restored. A recipe or saved meal that points to a saved item
missing from the file is kept unchanged and listed as a warning; at use it resolves with "This saved item was
deleted." as missing data. Nothing is removed or replaced by another food. A recipe whose ingredient is a recipe
or meal is refused (no nested recipes in V1).

## Approved specification clarifications (product owner, 18 Dec 2026)

1. **Duplicate prevention** keeps the five tables: lightweight action records live in `meta` for 7 days, with a
   payload fingerprint. Repeated submissions reuse the action id; conflicting payloads are refused; a delayed
   retry after Undo or deletion does not re-add entries.
2. **Restore and delete all** start a new epoch, which makes earlier Undo actions and pending writes stale.
3. **Restore date exception.** Normal logging allows only today or earlier on this device
   (`assertLoggableDate`). A restored entry is accepted if its date is no later than the latest calendar date
   anywhere on Earth (UTC+14) at the earlier of now and the backup's `exportedAt`. This accepts entries logged
   legitimately in any time zone (for example a backup from UTC+14 restored in UTC−12) and old history of any
   age, and still refuses dates that could not have been "today" anywhere. Original calendar dates are kept,
   never shifted.
4. **Backup limit: 50 MB (provisional),** confirmed by the measurements below. Files above it are refused
   before parsing, and the app never generates one.
5. **Calorie visibility is on by default.** Turning it off hides calories in the UI (Milestone 5 and 6), keeps
   all calorie data and creates no calorie target.
6. **Persistent storage is best effort.** `requestPersistence` asks the browser to keep the data and reports
   its answer; it is not a guarantee against data loss. `storageStatus` reports usage and quota, or null when
   the browser does not say, for explaining on-device storage limits.
7. **Real-browser testing** uses a test-only harness (`tests/e2e/harness/`), built into `dist-harness/`,
   served only by the local test server and never deployed. A test checks the production build contains no
   harness code. **Safari/WebKit verification is part of the Milestone 7 release acceptance criteria.**

## Measured backup sizes (heavy use: 15 entries a day)

| Data | Entries | Backup size | Chromium: generate / validate / restore | Node (fake IndexedDB) |
|---|---|---|---|---|
| 1 year | 5,475 | 6.2 MB | 0.4 s / 0.06 s / 0.5 s | 0.14 s / 0.05 s / 0.12 s |
| 5 years | 27,375 | 30.8 MB | 2.2 s / 0.3 s / 2.9 s | 0.7 s / 0.3 s / 0.9 s |

About 1.2 KB per entry. Chromium's JS heap was 61 MB after the 5-year round trip. At this rate the 50 MB
limit is reached after about 8 years of heavy use (about 2.6 years at 45 entries a day). Measured by
`backupSize.test.ts` and `tests/e2e/storage.spec.ts`; numbers vary by device.

## Tests

| What | Where |
|---|---|
| Opening, defaults, newer data, upgrades, failed migration, version change, failed transactions | `db.test.ts` |
| Action ids, conflicts, concurrency, partial deletion, Undo, delayed retries, stale edits, null states | `entries.test.ts` |
| My Menu, missing references, past entries unchanged, goals, settings, history | `menu.test.ts` |
| Backup round trip, validation, date exception, stamps, epochs, rollback, delete all | `backup.test.ts` |
| Persistence and generate-versus-save | `persistence.test.ts` |
| Sizes and timings | `backupSize.test.ts` |
| Real Chromium: reload, browser reopen, two tabs, upgrade, failed migration, backup and restore, rollback, sizes, harness excluded | `tests/e2e/storage.spec.ts` |

## Limitations

- Chromium only in this environment; WebKit/Safari and Firefox are verified at release (Milestone 7).
- A real quota error is simulated (a `QuotaExceededError` thrown inside the transaction); filling a real disk is not tested.
- Action records last 7 days: a retry of the same action more than 7 days later would be applied again.
- A download cannot be confirmed as saved in browsers without a save dialog (Safari, Firefox).
- The 50 MB limit is provisional and can be revisited with the measurements above.
