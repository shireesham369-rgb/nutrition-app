# Food data

The app bundles USDA public-domain food data, prepared at build time into `public/data/`.

| Step | Command |
|---|---|
| Download the official files into `data/raw/` (not committed) and verify checksums | `npm run data:download` |
| Build `public/data/` and `data/build-report.json` | `npm run data:build` |
| Verify checksums, reproducibility and source values | `npm run data:verify` |

Sources (`data/sources.json`): SR Legacy 2018-04, FNDDS 2021–2023 (FoodData Central 2024-10-31),
FPED 2021–2023 and Foundation Foods 2026-10-29 (used only through reviewed pairings).

## Outputs

- `public/data/foods.json`: 12,728 foods (7,448 SR Legacy, 5,280 FNDDS), one per line. Each keeps its source
  id (`sr:<FDC ID>` or `fndds:<food code>`), USDA name, category, eight nutrients per 100 g, household
  portions, and where relevant its source tags, estimated nutrients, withheld values (`audit`) and alias.
- `public/data/recipes.json`: the 18 reference recipes, as definitions. Their nutrition is calculated by the
  nutrition engine (milestone 2), never stored.
- `public/data/search-index.json`: the prebuilt MiniSearch index of foods and reference recipes.
- `data/build-report.json`: counts, removals, nutrient completeness, alias totals, file sizes and every flag.

## Curated files (`data/curated/`)

- `aliases.csv`: familiar display names and English, Hindi and Telugu search names for common foods.
  `match = exact` lists other names for the same food in the same state. `match = closest` lists names of a
  related food USDA lacks (for example toor dal, which is split, for whole pigeon peas); those rows need a
  note explaining the difference, and search reports them as closest, never exact.
- `recipes.json`: reference recipes. Ingredients are SR foods in the state named, in grams. Substitutions
  are disclosed per ingredient; ingredients with no usable data (curry leaves, asafoetida, amchur) are listed
  with `foodId: null` and a reason, so totals become "at least". Cooked and serving weights stay `null`
  until measured.
- `foundation-pairings.csv`: reviewed Foundation pairings. Empty in this release.

Curation rules: SR baby foods (category 3, 345 foods) and FNDDS baby foods, infant formulas and human milk
(WWEIA 9002–9602, 152 foods) are removed. Fast-food and restaurant records are kept. Meaningless portions
("Quantity not specified", "surface inch", "Guideline amount") are dropped.

Nutrient mapping, units and data rules: see [NUTRIENT_MAPPING.md](NUTRIENT_MAPPING.md).
