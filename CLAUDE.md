# CLAUDE.md: Nutrition app V2 (building on V1)

An offline-first PWA that helps people see how everyday food choices relate to their own nutrition goals. Principle: **track once, reuse effortlessly.**

## Sources of truth (in priority order)
1. `docs/v2-feature-plan.md`, the approved V2 requirements with the later additions at its top, built in the milestones of the approved roadmap (https://claude.ai/artifact/NkMoNcnjUsp1ftMgi2b5R4).
2. `docs/v1-implementation-spec.md`, for everything the V2 plan does not change (source: https://claude.ai/artifact/FZTJGnregxsQTcSyzSRe7y)
3. **Frozen Figma**, the Version 1 UI page (9 screens): https://www.figma.com/design/zEDSkpAGFwn7aFvlqrjY87/Nutrition-App?node-id=1972-208. Figma wins on layout and style; the spec wins where Figma shows superseded behaviour.
4. `docs/v1-technical-plan.md` (source: https://claude.ai/artifact/3rq5Z7pSzXwNWJoXUFkQ3L)
5. `docs/v1-setup-guide.md` (source: https://claude.ai/artifact/C2ujB7G4GrP5ioQamdACcr)

The `docs/` files are Markdown copies of the approved sources. If a copy and its source differ, the source wins: flag it, don't edit the copy on your own. Earlier research docs, wireframes and visual explorations are historical only. Never invent requirements; if something is unclear or conflicts, stop and ask.

### V1 rules the V2 plan replaces
Each applies from the milestone that builds it; until then the screens keep V1 behaviour.
- **Four tabs** (Home, My Menu, Log, Progress) become Today (`/`), My Menu and Progress (milestone 2a, built on its branch). Additions A3 to A5, A7 and A8: Today stays in a preview until users have tried it and the product owner approves the merge.
- **Fixed meal slots** become categories the person can add, rename, reorder, hide, archive, restore and delete (addition A11). Milestone 2a adds the Manage meals screen (`/meals`). A deleted category stays in storage as `deleted`, so past days keep its name.
- **"The app never generates a target":** the app may suggest targets only from a method the product owner has approved, and saves one only after the person reviews and accepts it (milestone 3). Until then targets are entered by the person.
- **Averages over every logged day** leave out days where the nutrient is entirely unknown, and show coverage (milestone 2, addition A2).
- V2 screens without a Figma frame are built from the existing components and tokens. No wireframes or new Figma work.

## Hard rules
- **V1 stays live and untouched until V2 is approved for release.** V2 pull requests go into the `v2` branch, never `main` (every merge to `main` deploys to production). Previews use their own database, never the live one.
- **No V2 public release without damaged V1 data recovery** (addition A1): valid data recovered, damaged entries kept separately, nothing lost silently.
- **V1 data must survive.** An upgrade never drops or changes a logged value, a failed upgrade leaves the V1 data as it was, and an upgrade is offered a backup first.
- **Figma is frozen and read-only.** Never modify Figma or generate new design explorations, frames or HTML design previews. Rendering, previewing and screenshotting the implemented React app for testing and review is allowed.
- No backend, accounts, paid APIs or AI. All user data stays on the device.
- **Unknown nutrient values are never zero.** Store them as `null`. Partial sums show "at least X" with a missing-data count; all-missing shows "unknown".
- Keep incomplete ("at least") visibly distinct from **Estimated** (estimated portions, recipes, FPED-derived values).
- No health scores, completion scores or "Mark complete". Days are only "Logged" or "No entries".
- Targets are optional. The app never sets one without the person's review and acceptance (see above for suggestions).
- Log today or past dates only, never future dates.
- Editing or archiving a My Menu item never changes past entries (entries store nutrition snapshots).
- My Menu is optional. Meal tags never restrict logging. No unnecessary confirmations: use Undo. Deleting a meal category asks first (addition A11).
- Calorie visibility off hides calories in every user-facing view; the data is still stored.
- Out of V1: barcode, photo, voice and natural-language logging; AI coaching; meal planning; check-ins; nested recipes; automatic tags.

## Approved architecture
- React + TypeScript + Vite, as a PWA (`vite-plugin-pwa`). React Router for three tabs: Today, My Menu, Progress. No extra state library.
- **Dexie** (IndexedDB) tables: `entries`, `menuItems`, `goals`, `settings`, `meta`. Indexes by date+meal and by food+last-logged.
- **MiniSearch** with a prebuilt index. Ranking: relevance first, then recent and frequent use, then curated common foods. History never lifts a poor match above a better one.
- A pure **nutrition module** (no UI imports) follows spec rule 3. Store full precision; round only on screen.
- **Food data:** a TypeScript build script turns USDA SR Legacy + FNDDS + FPED (public domain) into `public/data/foods.json`. Keep source IDs, dataset release and per-nutrient source tags. Keep usable fast-food and restaurant records. Keep conflicting FPED values for audit, but show materially inconsistent added sugar as unavailable. Validate and disclose every reference-recipe substitution.
- **Duplicates:** each add or repeat carries one action id; storage ignores a repeated action id; Undo removes only that action's entries.
- **Restore:** validate, preview, offer a backup of current data, get explicit confirmation, then replace everything in one transaction.
- **Offline:** say "ready offline" only after caching is confirmed complete. Explain on-device storage limits.
- **Hosting:** GitHub Pages, which serves the app from a sub-folder. Configure the Vite `base`, router basename and asset paths for it.

## Design system
- Tokens follow **Brand → Alias → Mapped** as CSS variables in `src/tokens/`, named as in the Figma variables. **Components use only Mapped (semantic) tokens.** Never hard-code a colour, size or spacing value.
- Keep the approved typography (Newsreader display, Figtree UI, existing text styles), colours (warm cream, olive, apricot, and the nutrient colours of `src/tokens/nutrients.css`), 4-pt spacing, component variants, the 393-pt mobile baseline and 44-pt minimum touch targets.
- Component names and variants match Figma (Food row → `FoodRow`). One CSS Module per component. Charts are plain SVG. Fonts are bundled for offline use.
- Screens without a Figma frame (Onboarding, Profile, recipe builder, custom food, sheets, empty and error states) are built from existing components and tokens only.

## Conventions
- Folders follow the setup guide: `data/{raw,curated,scripts}`, `public/data`, `src/{tokens,components,screens,nutrition,storage,search}`, `tests/e2e`. `data/raw` is gitignored.
- Tests sit beside their source (`portion.ts` and `portion.test.ts`). Use Vitest, fake-indexeddb, React Testing Library and Playwright.
- Small commits with plain-language messages.

## Milestone workflow
V1 milestones 0 to 7 and V2 milestone 1 (foundations) are complete (`docs/release/v2-m1-results.md`). V2 follows the milestones of the approved V2 plan. The roadmap is approved. Milestone 2a (Today): layout C3 is approved, its visual direction is frozen, and the full screen is built in the pull request's preview. It waits for user testing and the product owner's approval to merge. One at a time:
1. **Plan** what will be built and how it will be checked. Wait for the product owner's approval.
2. Work on a branch, in small steps.
3. Run every check the milestone requires (type check, unit tests, end-to-end tests, build).
4. **UI changes:** before review, capture Playwright screenshots of each changed screen and state at a **393 CSS-pixel viewport, deviceScaleFactor 2** (the baseline for visual comparison), and share them with the pull request next to the matching Figma frame name.
5. Open a pull request. **Nothing merges without the product owner's review; UI pull requests need visual approval of the screenshots.**
6. **Before approving a major functional milestone,** provide an interactive preview the product owner can use in a browser (method set up in milestone 0).
Never start the next milestone, or work outside the approved scope, without approval.

## Working efficiently
- Read only the doc sections the task needs. Don't re-analyse frozen designs; open a Figma frame only when building or checking that screen.
- No unrelated refactoring and no unnecessary tool calls.
- While working, run the tests for what changed. Run the full milestone checks once, before review.

## Cloud development environment
- Development runs in Claude Code on the web (a cloud container). Nothing is installed locally. The container is temporary: commit and push before ending a session.
- **Node.js 22.22 or later is required** (some approved libraries need it). The cloud has 22.23.5. Set `engines.node` to match and use Node 22 in GitHub Actions.
- Dependency versions are pinned in `package.json` and `package-lock.json`. Install with `npm ci`, and verify Node 22 compatibility before adding or upgrading a dependency.
- **Playwright:** `@playwright/test` is pinned to 1.63.x, which matches the cloud's preinstalled browser. The config uses no hard-coded browser path. In the cloud, never run `playwright install`. In GitHub Actions, run `npx playwright install --with-deps chromium`.
- The network allows npm, GitHub and the USDA hosts (fdc.nal.usda.gov, api.nal.usda.gov, www.ars.usda.gov). Other hosts are blocked.
