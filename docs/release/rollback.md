# Production rollback

Production is the root of the `gh-pages` branch, published by the **Deploy production** workflow. Each
deploy is one commit on `gh-pages`, and pull request previews live in `pr-preview/` and are never touched
by a production deploy or a rollback.

## When to roll back

A release breaks something people rely on (logging, search, backup or restore, opening the app) and a
fix will take longer than a rollback.

## Steps (about 5 minutes)

1. On GitHub, open **Actions → Deploy production → Run workflow**.
2. In **Tag or commit to publish**, enter the last good release tag (for example `v1.0.0`) or commit SHA
   on `main`. Run it.
3. The workflow type checks, tests and builds that exact commit, then publishes it to the site root.
4. Check `https://shireesham369-rgb.github.io/nutrition-app/` in a private window: it opens, and the
   Profile offline note becomes "Ready offline".
5. Fix forward on a branch as usual. The next merge to `main` deploys again after CI passes.

## What people see

- **Data is never touched.** A rollback changes the app's files only; the data stays in each person's
  browser.
- **Open apps keep the version they have** until every window is closed (the same rule as an update), then
  the rolled-back version applies on the next open.
- **V2 cannot be rolled back to V1.** V2 has storage format 2 and V1 refuses it (without changing it), so after
  the V2 release a problem is fixed with a new V2 version. The backup offered before the update is in format 1
  and restores in either.
- **Storage format:** V1.0.0 has storage format 1. Rolling back to a release with the same format is safe.
  If a future release upgrades the format, an older version refuses the newer data and says so without
  changing it ("Your data was saved by a newer version of the app"), so a rollback across a format change
  needs a fix forward instead.
- **Only roll back to V1.0.0 or later.** Earlier commits have no service worker, so devices that already
  have V1's offline copy would keep using it rather than the rolled-back files.

## If the workflow itself is broken

Revert the bad merge on `main` (GitHub's **Revert** button on the pull request), merge the revert, and
CI then deploys it. This is slower, because the full CI suite runs first.
