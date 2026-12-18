# Nutrient mapping, units and data rules

How the eight app nutrients are taken from the USDA sources. The build enforces every rule below;
`npm run data:verify` re-checks them against the raw files.

## Basis

Every stored value is **per 100 g of the food as described** (raw, cooked, dry and so on), at full source
precision. Rounding happens only on screen. Portions are separate gram weights.

## Mapping

| App key | Unit | SR Legacy (`nutrient_id` = FDC id) | FNDDS (`nutrient_id` = legacy number) | USDA name and unit |
|---|---|---|---|---|
| `energy` | kcal | 1008 | 208 | Energy, KCAL |
| `protein` | g | 1003 | 203 | Protein, G |
| `carbs` | g | 1005 | 205 | Carbohydrate, by difference, G |
| `fat` | g | 1004 | 204 | Total lipid (fat), G |
| `fiber` | g | 1079 | 291 | Fiber, total dietary, G |
| `sugar` | g | 2000 | 269 | Total Sugars (SR) / Sugars, total (FNDDS), G |
| `addedSugar` | g | none | none: from FPED | FPED `ADD_SUGARS (tsp. eq.)` × 4.2 |
| `sodium` | mg | 1093 | 307 | Sodium, Na, MG |

FNDDS's `food_nutrient.csv` uses the legacy nutrient numbers in its `nutrient_id` column; SR Legacy uses FDC
nutrient ids. Before building, the script reads each dataset's own `nutrient.csv` and stops if any id,
number, name or unit differs from this table, or if the app unit differs from the USDA unit
(`data/scripts/lib/nutrientMap.ts`). No unit conversion is needed: the units already match.

## Added sugar (FPED 2021–2023)

- FPED gives "the quantity of 37 components/100 g of food/beverage in FNDDS" (FPED documentation, overview),
  so it shares the per-100-g basis.
- Added sugars are in teaspoon equivalents: "Added sugars (g) / 4.2 = teaspoon equivalents" (FPED
  documentation, section 36 "Added Sugars", p. 40). So **grams = teaspoon equivalents × 4.2**.
- FPED rows are matched by FNDDS food code: all 5,280 kept FNDDS foods have a row. A food that ever lacks
  one is flagged `fped-missing` and its added sugar stays unknown.
- Values are derived from recipes, so they are tagged `sources.addedSugar = "fped"` and listed in `estimated`.
- SR Legacy has no added sugar: it is stored as unknown (`null`) for every SR food, never zero, except
  where `data/curated/added-sugar-reviews.csv` holds a reviewed decision (Milestone 2, decision 2):
  - `none`: a plain single ingredient (grain, legume, vegetable, fruit, spice, oil, salt, water, plain
    dairy) reviewed as containing no added sugar. Stored as a genuine `0`. Its own sugar is naturally
    occurring and is never counted as added.
  - `sweetener`: the food is itself an added sugar (granulated table sugar), so its added sugar equals its
    total sugar.
  Both are tagged `sources.addedSugar = "review"` and carry `reviews.addedSugar` (status and reason), so a
  reviewed value is never presented as USDA data. Only SR foods with unknown added sugar can be reviewed,
  the row must repeat the food's exact USDA name, FPED values (including withheld ones) are never
  overridden, and a food whose USDA name suggests it may be sweetened, flavored or mixed is refused a
  reviewed zero. The 45 reviewed foods are every SR ingredient of the reference recipes; all other SR foods stay
  unknown.

## Unknown versus zero

- A nutrient with no row, or an empty amount, is stored as `null` (unknown).
- A row with amount 0 is a genuine zero and is stored as `0`. FPED's zero (including foods with
  `NO_COMPONENTS = "None"`) is a genuine zero.
- The build report counts known, zero and unknown values for each nutrient and dataset
  (`data/build-report.json`, `completeness`).

## Materially inconsistent values

These values are **withheld**: kept in the food's `audit` field with the reason, stored as `null`, and so
shown as unavailable. They are listed in the build report for review.

| Check | Rule | Foods |
|---|---|---|
| `added-sugar-conflict` | FPED added sugar above the food's total sugar by more than 0.5 g per 100 g | 22 |
| `sugar-above-carbs` | Total sugar above total carbohydrate by more than 0.5 g per 100 g | 8 |
| `reviewed-withheld` | A reviewed decision in `data/curated/withheld-values.csv`, with reason and evidence | 1 food |

**Paneer (`fndds:14110050`).** The FNDDS recipe is 97 g whole milk and 3 g vinegar with only water removed, so
all the lactose stays in: 22.46 g carbohydrate and 23.33 g sugar per 100 g. Real paneer loses most lactose in the
whey. Energy depends on that carbohydrate, and protein, fat and sodium come from the same whole-milk model with
no independent public-domain source, so all six are withheld. Fiber (0) and FPED added sugar (0) are kept: neither
ingredient contains any.

The 0.5 g tolerance absorbs FPED's rounding to the nearest 0.5 teaspoon. Fiber above carbohydrate and
protein + carbohydrate + fat above 100 g are reported if they occur, without changing values (none occur
in this release). Blocking checks stop the build: duplicate ids or nutrient rows, negative or non-numeric
values, energy above 902 kcal per 100 g, and portions without a positive weight.

## Foundation Foods

Foundation values replace SR values only through reviewed pairings in `data/curated/foundation-pairings.csv`
(food identity, preparation state and nutrient definition all match). Energy and added sugar are never
paired. The list is empty in this release, so no Foundation values are used.

## Integrity

`data/sources.json` records each official file's URL, release and SHA-256. `npm run data:download` and every
build verify the files against it. `npm run data:verify` also rebuilds into a temporary folder, confirms the
committed outputs are reproduced byte for byte, and compares selected foods against values read straight
from the raw files by a separate reader.
