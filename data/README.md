# Food data

The app bundles USDA public-domain food data, prepared at build time into `public/data/`.

| Step | Command |
|---|---|
| Download the official files into `data/raw/` (not committed) and verify checksums | `npm run data:download` |
| Build `public/data/` and `data/build-report.json` | `npm run data:build` |
| Verify checksums, reproducibility and source values | `npm run data:verify` |

Sources (`data/sources.json`): SR Legacy 2018-04, FNDDS 2021–2023 (FoodData Central 2024-10-31),
FPED 2021–2023 and Foundation Foods 2026-10-29 (used only through reviewed pairings, so it is downloaded and
checked only once `foundation-pairings.csv` has rows; `npm run data:download -- --all` fetches it anyway).
Downloads that fail their checksum are retried, bypassing cached copies, and are never saved.

## Outputs

- `public/data/foods.json`: 12,728 foods (7,448 SR Legacy, 5,280 FNDDS), one per line. Each keeps its source
  id (`sr:<FDC ID>` or `fndds:<food code>`), USDA name, category, eight nutrients per 100 g, household
  portions, and where relevant its source tags, estimated nutrients, withheld values (`audit`) and alias.
- `public/data/recipes.json`: the 18 reference recipes, as definitions. Their nutrition is calculated by the
  nutrition engine (milestone 2), never stored.
- `public/data/search-index.json`: the prebuilt MiniSearch index of foods and reference recipes.
- `public/data/search-notes.json`: curated notes for searches the data cannot answer, such as poha (flattened rice).
- `data/build-report.json`: counts, removals, nutrient completeness, alias totals, file sizes and every flag.

## Curated files (`data/curated/`)

- `aliases.csv`: familiar display names and English, Hindi and Telugu search names for common foods.
  `match = exact` lists other names for the same food in the same state. `match = closest` lists names of a
  related food USDA lacks (for example toor dal, which is split, for whole pigeon peas); those rows need a
  note explaining the difference, and search reports them as closest, never exact.
- `recipes.json`: reference recipes. Ingredients are SR foods in the state named, in grams. Substitutions
  are disclosed per ingredient; ingredients with no usable data (curry leaves, asafoetida, amchur, gongura leaves) are listed
  with `foodId: null` and a reason, so totals become "at least". Ingredients that are themselves added sugar
  carry `countsAsAddedSugar`. Cooked and serving weights stay `null` until measured.
- `foundation-pairings.csv`: reviewed Foundation pairings. Empty in this release.
- `withheld-values.csv`: reviewed decisions to withhold unreliable source values, with reason and evidence.
  The values stay in each food's `audit` field; nothing replaces them.
- `search-notes.csv`: notes shown for queries with no matching food.

Alias rules: an exact name must mean the same food, variety and preparation state as the record. Bare names
that leave the state or variety open (rice, chawal, tofu) are not exact names; text search still finds those
records. Before a closest row is added, USDA is checked for an exact record (for example mooli → oriental
radish, maida → unenriched all-purpose flour, santra → mandarin). Closest notes state the difference without
claiming how large it is unless there is evidence.

Reference recipes are app-authored estimates: each has a provenance statement, assumptions, and a serving
description in words. Ingredients with no usable data (curry leaves, asafoetida, amchur, gongura leaves) are
listed with `foodId: null` and a reason.

Curation rules: SR baby foods (category 3, 345 foods) and FNDDS baby foods, infant formulas and human milk
(WWEIA 9002–9602, 152 foods) are removed. Fast-food and restaurant records are kept. Meaningless portions
("Quantity not specified", "surface inch", "Guideline amount") are dropped.

Nutrient mapping, units and data rules: see [NUTRIENT_MAPPING.md](NUTRIENT_MAPPING.md).
