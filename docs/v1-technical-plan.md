# V1 technical plan

> Markdown copy of the approved source: https://claude.ai/artifact/3rq5Z7pSzXwNWJoXUFkQ3L (copied 18 Dec 2026). If this copy and the source differ, the source wins.

V1 is a web app that installs like a phone app, keeps all of a person’s data on their own device, and works with no internet connection. It needs no server, no paid service and no AI. The food data is public-domain USDA data bundled into the app, measured at about 0.5 MB compressed.

## Database results

### Added sugar (FPED)

FPED 2021–2023 is built on the same FNDDS 2021–2023 foods the app uses, and it matches all 5,432 of them by food code, with identical names. It gives added sugar in teaspoon equivalents per 100 g, where 1 teaspoon equivalent = 4.2 g ([FPED documentation](https://www.ars.usda.gov/ARSUserFiles/80400530/pdf/fped/FPED_2123_Documentation.pdf)).

| Check | Result |
|---|---|
| Food identifiers | All 5,432 FNDDS food codes match, with 0 name mismatches |
| Units | Teaspoon equivalents per 100 g, converted at × 4.2 to grams |
| Plausibility | 22 foods (0.4%) show added sugar above total sugar by more than 0.5 g, from FPED’s 0.5-teaspoon rounding. These are stored as given and flagged as estimated. |
| Spot checks | Tea with milk: 6.3 g of 8.7 g total sugar. Ketchup: 18.9 of 21.5. Chutney: 42.4 of 42.7. Roti, dal and idli: 0. |
| Coverage of the bundled set | 43% of foods. That is every prepared FNDDS food, and none of the 7,027 SR Legacy ingredients. |

**Outcome:** added sugar is reliable for prepared foods but unknown for basic ingredients and most recipes. Following your rule, I removed it from the default goal suggestions in the [V1 spec](https://claude.ai/artifact/FZTJGnregxsQTcSyzSRe7y). It stays an optional nutrient with a limited-data explanation. FPED values are derived from recipes, so they carry an “Estimated” source tag. Reference recipes count added sugar only from ingredients that are themselves added sugars, such as table sugar, the same method FPED uses.

### Measured dataset size

I processed the real files into the app’s planned format: the eight nutrients, household portions with gram weights, category, and source ID.

| Measure | Result |
|---|---|
| Foods kept | 12,728: 7,448 SR Legacy and 5,280 FNDDS |
| Removed as irrelevant | 345 SR baby foods and 152 FNDDS baby foods and infant formulas. The 312 fast-food and 109 restaurant-chain items are kept, so people are not limited by what they eat. |
| Exact duplicates found | 0 within each dataset. SR and FNDDS overlap in meaning, not in records, so both are kept. |
| Foods with a household portion | 95% |
| Nutrient completeness | Fiber 96%, sugar 86%, added sugar 43%. Energy, protein, carbs, fat and sodium are near 100%. |
| Size | 3.06 MB raw JSON, **0.51 MB gzip-compressed** |

The size and completeness figures were measured before the 421 fast-food and restaurant records were restored, and are remeasured in milestone 1. The full dataset is small enough to bundle, so no coverage needs to be cut.

### Curation rules for the build script

- **Keep source IDs and provenance.** Every food keeps its ID (`sr:171477`, `fndds:11100000`), its dataset and release (“SR Legacy 2018-04”, “FNDDS 2021–2023”, “FPED 2021–2023”) and a per-nutrient source tag.
- **Keep variations.** Raw, cooked, salted and unsalted forms stay separate. Only identical records would be merged, and none were found.
- **Foundation:** use its value only when the food identity, preparation state and nutrient definition all match an SR record. Each such pairing is a reviewed, listed mapping, never automatic.
- **Portions:** keep household portions. Drop meaningless ones (“Quantity not specified”, “1 surface inch”, “guideline amount”).
- **Names and aliases:** a hand-curated file gives the 200 to 300 most common foods a familiar display name and English, Hindi and Telugu aliases, for example toor dal, kandi pappu and pigeon peas. The USDA name stays visible as secondary text.

## Indian reference recipes

All 18 proposed dishes can be built from public-domain SR Legacy ingredients, except for a few small items with no data. Poha cannot be built at all, because no source we can legally use has flattened rice. I left it out rather than substitute plain rice.

**How they are calculated**

- **Same math as the app:** each dish uses the app’s own recipe math (spec rule 3).
- **Ingredient amounts:** I author these as a standard home recipe. They are recipe definitions, not nutrient values, and should get one review before release.
- **Oil and salt:** both are listed at their actual amounts and counted in full. Deep-fried dishes such as poori and vada are excluded, because oil absorption can’t be calculated reliably.
- **Cooked yield:** this isn’t in any reusable data. Each dish is logged per serving, and grams are offered only after we measure a cooked weight.
- **Ingredients with no data:** curry leaves, asafoetida, jaggery and ready-made spice powders are listed by name with no values. The dish’s totals then read “at least”, and the app names the missing ingredient. Spice blends such as garam masala and sambar powder are instead written out from their single spices, which do have data.
- **Labels:** every dish is labelled Estimated. People can log it directly, or save a copy to My Menu and edit it.

| Dish | Region | Key data used | Gaps or flags |
|---|---|---|---|
| Masala dosa | South | Raw and parboiled rice, mungo beans (urad), potato, oil | Whole urad stands in for split urad dal and is named on the recipe. Curry leaves have no data. |
| Pesarattu (moong dosa) | Telugu | Mung beans, ginger, chili, onion, oil | |
| Coconut chutney | South | Raw coconut, chickpeas (roasted chana), chili, oil | Roasted chana is named. Curry leaves have no data. |
| Tomato pappu (dal) | Telugu | Pigeon peas (toor), tomato, oil | Asafoetida has no data. |
| Rasam | South | Tamarind, tomato, pigeon peas, pepper, cumin | Curry leaves have no data. |
| Ven pongal | South | Rice, mung beans, ghee, pepper, cumin, cashew | |
| Lemon rice | South | Rice, lemon juice, peanuts, turmeric, mustard | Curry leaves have no data. |
| Curd rice | South | Rice, whole-milk yogurt, milk, ginger | |
| Gongura pachadi | Telugu | Roselle leaves, chili, oil, garlic | |
| Toor dal tadka | North | Pigeon peas, ghee, cumin, onion, tomato | Asafoetida has no data. |
| Rajma | North | Kidney beans, onion, tomato, oil, single spices | |
| Chole (chana masala) | North | Chickpeas, onion, tomato, oil, single spices | |
| Palak dal | All | Mung or pigeon peas, spinach, oil | |
| Vegetable khichdi | All | Rice, mung beans, peas, carrot, ghee | |
| Aloo sabzi | All | Potato, oil, turmeric, cumin | |
| Bhindi fry | All | Okra, oil, spices | Shallow-fried, so all oil is counted. |
| Aloo paratha | North | Whole-wheat atta, potato, ghee | |
| Masala chai (Indian cup, 150 ml) | All | Brewed black tea, whole milk, sugar, ginger, cardamom | The sugar counts as added sugar. |

Idli, plain dosa, sambar, upma, dal, roti and biryani already exist in FNDDS, with Indian-sized portions, so they need no reference recipe.

## Architecture at a glance

*Everything inside the dashed line runs on the person's device.* (Text version of the source diagram; the source artifact holds the original drawing.)

```mermaid
flowchart TB
  subgraph device["On the person’s phone or computer: works offline, no server"]
    screens["Screens (React)<br/>Built from the frozen Figma tokens"]
    search["Food search<br/>Bundled USDA foods, aliases<br/>and reference recipes"]
    engine["Nutrition engine<br/>Portions, recipes, totals<br/>and snapshots"]
    data["Your data (IndexedDB)<br/>Entries, My Menu, goals,<br/>settings"]
    cache["Offline cache<br/>Service worker keeps app files"]
    backup["Backup file<br/>Export and restore as JSON"]
    screens --> search
    screens --> engine
    screens --> data
    engine --> data
    data --> backup
  end
  host["Static host<br/>GitHub Pages, free"] -->|"Sends the app files on the first visit and on updates.<br/>No personal data ever leaves the device."| cache
```

The screens ask three helpers for everything: food search, the nutrition engine and the on-device database. The only thing on the internet is a free static host that delivers the app’s files.

## Each decision explained simply

### 1. Framework and technology stack

**Recommendation:** React with TypeScript, built with Vite, delivered as a Progressive Web App (PWA).

- **React** builds the interface from reusable components, much like Figma components with variants. A `FoodRow` is defined once and reused on search, My Menu and Log.
- **TypeScript** is JavaScript with labels on every piece of data, such as “an entry always has a date and a meal”. The editor flags a mistake before the app runs, which matters for nutrition math.
- **Vite** runs the app on your computer while you build, refreshes instantly when you save, and packages the final files.
- **A PWA** is a website that people can add to their home screen. It opens full screen and works offline, with no app store review.
- **React Router** maps the four tabs to four addresses, so the back button and links work.
- **No extra state library.** The saved data lives in the on-device database, and screens read it directly. That removes a whole layer you would otherwise have to learn.

### 2. Local food database and search

**Recommendation:** a build script turns the USDA downloads into one compact food file that ships with the app, plus a search index prepared in advance.

- **The build script** runs on the developer’s computer, not in the app. It applies the curation rules above and writes `foods.json`. Each food has its source ID, display name, aliases, category, nutrients per 100 g, household portions in grams and per-nutrient source tags.
- **Hand-edited files** sit beside it: `aliases.csv` for the 200 to 300 common foods in English, Hindi and Telugu, and `recipes.json` for the 18 reference recipes. Editing a spreadsheet-like file is enough to improve names; no code changes are needed.
- **Search** uses MiniSearch, a small free library. It matches the start of words (“pap” finds pappu) and tolerates small typos.
- **Ranking**, in order: how well a food matches the search words comes first. Among similarly good matches, foods the person logs recently and often rise higher, then the curated common foods. History never lifts a poor match above a clearly better one.
- **Speed** is measured on a mid-range phone during the build. If loading 3 MB of data is slow there, the fallback is to load it in the background after the first screen appears.

### 3. IndexedDB for user data

**Recommendation:** IndexedDB, the database built into every browser, used through a helper library called Dexie.

- **IndexedDB** stores data on the device, survives closing the app, and needs no account or server. Its raw interface is awkward, so Dexie gives it simple commands such as “add this entry” and “get today’s Lunch”.
- **Live updates:** Dexie can tell a screen when its data changes, so Home updates the moment a food is logged.
- **Tables** (like tabs in a spreadsheet):
   - `entries`: one row per logged food, with date, meal slot, action ID, amount, unit, grams, amount source and the nutrition snapshot.
   - `menuItems`: My Menu foods, meals and recipes, each with a version number and an archived flag.
   - `goals`: the chosen goal and nutrient targets.
   - `settings`: meal slot names, calorie visibility and similar choices.
   - `meta`: the data format version, so later releases can upgrade old data safely.
- **Last-used portions** and logging history are worked out from `entries`, so nothing is stored twice.

### 4. Nutrition calculations and recipe yield

**Recommendation:** one self-contained calculation module that knows nothing about screens.

- It follows spec rule 3 exactly: grams = quantity × grams per unit, nutrients scale from per-100 g values, recipe per serving = total ÷ servings.
- **Per 100 g of a recipe** is offered only when a cooked weight is entered. Otherwise the recipe is logged by servings.
- **Unknown values are never zero.** The module returns a total plus how many items are missing that nutrient, and the screen shows “at least”.
- **Rounding happens only on screen.** Stored numbers keep full precision, so totals don’t drift.
- Because it is separate, every rule can be tested with worked examples, without opening the app.

### 5. Historical nutrition snapshots

**Recommendation:** each entry stores a copy of the values used when it was logged.

- The copy holds the nutrients for that amount, the food’s source ID, dataset release and item version.
- Editing or deleting a My Menu item later never changes past days.
- Repeat meal follows the spec’s snapshot rule: current version first, the old snapshot only when the item was permanently deleted.
- Each snapshot is a few hundred bytes, so years of logging stay small.

### 6. Offline functionality

**Recommendation:** a service worker, generated by the free `vite-plugin-pwa` tool.

- A service worker is a small background script that saves the app’s files and the food data on the first visit. After that, the app opens and works with no connection.
- The app makes no network requests while in use, so there is no “offline mode” to design. Offline is simply how it works.
- **Updates** download quietly in the background and apply the next time the app opens.

### 7. Data persistence, export and restore

**Recommendation:** ask the browser to keep the data, and give people a backup file they control.

- **Persistence:** the app asks the browser for persistent storage, which makes it much less likely to clear the data when space runs low. Safari may also remove data from sites that are not used for a while unless the app was added to the home screen, so the app encourages installing it.
- **Export:** one JSON file with every table, the data format version and the export date. People can save it to Files, Drive or email it to themselves.
- **Restore:** the app checks the file first (right app, readable version, valid records), shows what it contains, and only then replaces the current data after confirmation.

### 8. Design system from the frozen Figma foundations

**Recommendation:** copy the Figma variables into code as design tokens, and build components that mirror the Figma components one to one. Figma is only read, never changed.

- **Tokens:** each Mapped variable (colors, type, spacing, radius) becomes a CSS variable in one `tokens.css` file, using the same names. A designer can find any value in both places.
- **Components** keep the Figma names and variants, for example Button with primary and secondary. Each one has its own small style file (CSS Modules), so styles never leak between components.
- **Fonts:** Newsreader and Figtree are open-licensed and bundled with the app, so they also work offline.
- **Charts** for Progress are drawn directly in SVG, which keeps them light and lets them use the same tokens.
- **Comparison:** each built screen is checked side by side against its Figma frame before it is called done.

## Build sequence, testing and deployment

### Build order

The order puts the riskiest, least visible parts first, so the screens are built on something proven.

1. **Food data pipeline:** the build script, alias file and reference recipes, checked against the numbers measured above.
2. **Calculation module** with its tests.
3. **Storage layer:** the Dexie tables, snapshots, export and restore.
4. **Design tokens and base components** from Figma.
5. **Screens in Figma order:** Home, Log, Food search, Food details, My Menu, Create meal, Nutrition Details, Progress.
6. **Flows:** quick add, multi-food sessions, Repeat meal, Undo and duplicate handling, wired across the screens.
7. **Offline, install and deployment.**

### Testing

- **Calculation tests (Vitest):** worked examples for every rule in spec section 3, including unknown values, recipe yield and rounding. These run in seconds on every change.
- **Storage tests:** the same tool with a pretend in-memory database (`fake-indexeddb`), covering snapshots, Undo by action ID and an export then restore round trip.
- **Component tests (React Testing Library):** checks such as “calories are hidden when visibility is off” and “the Already logged indicator appears”.
- **End-to-end tests (Playwright):** a robot browser runs a few key journeys, including logging a food with the network switched off, repeating a meal, and restoring a backup.
- **Real devices:** a manual pass on an iPhone in Safari and an Android phone in Chrome, installed to the home screen.
- **Usability:** the UX hypotheses in the spec, such as the 3-day trend, are validated with real participants. No results are assumed.

### Deployment

- The code lives in a GitHub repository.
- On every update to the main branch, GitHub Actions runs the tests, builds the app and publishes it to GitHub Pages. Both are free.
- The result is a public web address for the portfolio, which people can open on a phone and add to their home screen.

## Approved decisions and safeguards

Product owner approved the architecture on 18 Dec 2026, with these decisions:

1. **Stack:** React, TypeScript and Vite as a PWA, with Dexie and MiniSearch.
2. **Hosting:** GitHub Pages.
3. **Restore:** replaces existing data, only after the file is validated, previewed and explicitly confirmed. The app offers a backup of the current data first. The restore runs as one database transaction, so a failure leaves the original data untouched.
4. **Reference recipes:** the product owner reviews all 18 before release. This does not block development.

Implementation safeguards:

- Keep usable fast-food and restaurant records.
- Keep conflicting FPED values for auditing, but show materially inconsistent added sugar values as unavailable until resolved.
- Keep unknown nutrient values unknown, and show incomplete totals (“at least”) differently from estimated recipe values (“Estimated”).
- Validate every ingredient substitution in reference recipes and disclose it on the recipe.
- Rank search results by relevance first, then by recent and frequent use.
- Explain the limits of on-device storage, and make export and restore reliable.
- Say the app is ready offline only after caching is confirmed complete.
- Configure navigation and asset paths for GitHub Pages, which serves the app from a sub-folder address.
- Keep the Brand → Alias → Mapped token layers in code. Components use only semantic Mapped tokens.
- Keep the approved typography, spacing, colors and component variants.
- Keep Figma frozen and read-only.
