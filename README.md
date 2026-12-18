# nutrition-app
A nutrition tracking app that helps users monitor their daily food intake and progress toward personal nutrition goals.

V1 is an offline-first web app (PWA) built with React, TypeScript and Vite. Project rules are in [CLAUDE.md](CLAUDE.md), and the approved requirements are in [docs/](docs/).

## Commands
Requires Node.js 22.22 or later.

| Command | What it does |
|---|---|
| `npm ci` | Installs the exact dependency versions from `package-lock.json` |
| `npm run dev` | Starts the app locally |
| `npm run typecheck` | Checks the TypeScript types |
| `npm test` | Runs the unit tests (Vitest) |
| `npm run test:e2e` | Builds the production and a simulated preview version, then runs the browser tests (Playwright) |
| `npm run check` | Runs all of the above checks |

## Hosting
- **Production:** every merge to `main` publishes to `https://shireesham369-rgb.github.io/nutrition-app/`.
- **Pull request previews:** each pull request from this repository is published to `/nutrition-app/pr-preview/pr-<number>/`, and the link is posted on the pull request. The preview is removed when the pull request closes.

Both are served from the `gh-pages` branch. Each deploy changes only its own folder.
