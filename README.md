# nutrition-app
A nutrition tracking app that helps users monitor their daily food intake and progress toward personal nutrition goals.

V1 is an offline-first web app (PWA) built with React, TypeScript and Vite. Project rules are in [CLAUDE.md](CLAUDE.md), and the approved requirements are in [docs/](docs/).

## Using the app
- **Offline:** after the first visit the app and its food database are saved on the device, and it works with no connection. Profile → Data on this device says "Ready offline" only once every file is confirmed saved.
- **Install:** Chrome, Edge and Android offer "Install app" in Profile. On iPhone or iPad, tap Share, then Add to Home Screen. The iPhone Home Screen app keeps its own data, separate from Safari: export a backup in Safari and restore it in the installed app.
- **Storage limits:** everything is stored only in this browser on this device. Browsers may clear it when space runs low, and Safari may clear data from sites not used for a while. "Ask the browser to keep data" and installing make this less likely, but nothing guarantees it, so keep a backup (Profile → Export backup).
- **Updates** download in the background and apply the next time the app opens with no window of it already open.

Release documents: [acceptance](docs/release/acceptance.md), [device checklist](docs/release/device-checklist.md), [rollback](docs/release/rollback.md), [V1.0.0 notes](docs/release/release-notes-v1.0.0.md).

## Commands
Requires Node.js 22.22 or later.

| Command | What it does |
|---|---|
| `npm ci` | Installs the exact dependency versions from `package-lock.json` |
| `npm run dev` | Starts the app locally |
| `npm run typecheck` | Checks the TypeScript types |
| `npm test` | Runs the unit tests (Vitest) |
| `npm run test:e2e` | Builds the production, a simulated preview and two simulated update versions, then runs the browser tests (Playwright). Chromium only; `PW_ENGINES=all` adds Firefox, WebKit and phone emulation (GitHub Actions) |
| `npm run icons` | Redraws the app icons in `public/icons/` from the brand tokens |
| `npm run check` | Runs all of the above checks |

## Hosting
- **Production:** every merge to `main` publishes to `https://shireesham369-rgb.github.io/nutrition-app/` once the full CI suite has passed. To roll back, see [docs/release/rollback.md](docs/release/rollback.md).
- **Pull request previews:** each pull request from this repository is published to `/nutrition-app/pr-preview/pr-<number>/`, and the link is posted on the pull request. The preview is removed when the pull request closes.

Both are served from the `gh-pages` branch. Each deploy changes only its own folder.
