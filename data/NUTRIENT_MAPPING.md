# Nutrient mapping, units and data rules

How the 29 app nutrients are taken from the USDA sources. The build enforces every rule below;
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
| `saturatedFat` | g | 1258 | 606 | Fatty acids, total saturated, G |
| EPA (part of `omega3`) | g | 1278 | 629 | PUFA 20:5 n-3 (EPA), G |
| DHA (part of `omega3`) | g | 1272 | 621 | PUFA 22:6 n-3 (DHA), G |
| `vitaminA` | µg | 1106 | 320 | Vitamin A, RAE, UG |
| `vitaminC` | mg | 1162 | 401 | Vitamin C, total ascorbic acid, MG |
| `vitaminD` | µg | 1114 | 328 | Vitamin D (D2 + D3), UG |
| `vitaminE` | mg | 1109 | 323 | Vitamin E (alpha-tocopherol), MG |
| `vitaminK` | µg | 1185 | 430 | Vitamin K (phylloquinone), UG |
| `thiamin` | mg | 1165 | 404 | Thiamin, MG |
| `riboflavin` | mg | 1166 | 405 | Riboflavin, MG |
| `niacin` | mg | 1167 | 406 | Niacin, MG |
| `vitaminB6` | mg | 1175 | 415 | Vitamin B-6, MG |
| `folate` | µg | 1190 | 435 | Folate, DFE, UG |
| `vitaminB12` | µg | 1178 | 418 | Vitamin B-12, UG |
| `calcium` | mg | 1087 | 301 | Calcium, Ca, MG |
| `iron` | mg | 1089 | 303 | Iron, Fe, MG |
| `magnesium` | mg | 1090 | 304 | Magnesium, Mg, MG |
| `phosphorus` | mg | 1091 | 305 | Phosphorus, P, MG |
| `potassium` | mg | 1092 | 306 | Potassium, K, MG |
| `zinc` | mg | 1095 | 309 | Zinc, Zn, MG |
| `copper` | mg | 1098 | 312 | Copper, Cu, MG |
| `selenium` | µg | 1103 | 317 | Selenium, Se, UG |

The first eight are the V1 nutrients. The order never changes, only grows, so stored V1 values keep their meaning.

**Omega-3** is EPA + DHA, and only when both are known. Neither dataset reports a total, and plant omega-3 (ALA)
is reported for too few foods to include, so the app calls it "Omega-3 (EPA + DHA)" and never total omega-3.
Vitamin A is in retinol activity equivalents and folate in dietary folate equivalents, the units dietary
references use. Vitamin D is in micrograms, not international units.

## Coverage of the V2 nutrients

Share of foods with a value (a measured zero counts as a value). The rest stay unknown and are never shown as zero.

| Nutrient | All 12,728 foods | SR Legacy | FNDDS |
|---|---|---|---|
| `saturatedFat` | 97.5% | 95.7% | 100% |
| `omega3` | 84.3% | 73.2% | 100% |
| `vitaminA` | 93.2% | 88.3% | 100% |
| `vitaminC` | 96.4% | 93.9% | 100% |
| `vitaminD` | 79.8% | 65.5% | 100% |
| `vitaminE` | 82.8% | 70.7% | 100% |
| `vitaminK` | 78.8% | 63.7% | 100% |
| `thiamin` | 96.9% | 94.8% | 100% |
| `riboflavin` | 97.1% | 95% | 100% |
| `niacin` | 96.9% | 94.8% | 100% |
| `vitaminB6` | 95.8% | 92.9% | 100% |
| `folate` | 89.7% | 82.4% | 100% |
| `vitaminB12` | 94.6% | 90.9% | 100% |
| `calcium` | 99.3% | 98.9% | 100% |
| `iron` | 99.4% | 98.9% | 100% |
| `magnesium` | 97.1% | 95% | 100% |
| `phosphorus` | 97.4% | 95.6% | 100% |
| `potassium` | 97.8% | 96.3% | 100% |
| `zinc` | 97% | 94.8% | 100% |
| `copper` | 96% | 93.2% | 100% |
| `selenium` | 92.8% | 87.7% | 100% |

Left out because the data is too thin or imprecise: trans fat (33% of foods), pantothenic acid (48%), ALA and
omega-6 (reported for few foods, or mixed with other fats), and biotin and iodine (no data). The full counts are
in `data/build-report.json`.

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
| `saturated-fat-above-fat`, `omega3-above-fat` | A part of fat above total fat by more than 0.5 g per 100 g | 0 |
| `reviewed-withheld` | A reviewed decision in `data/curated/withheld-values.csv`, with reason and evidence | 1 food |

**Paneer (`fndds:14110050`).** The FNDDS recipe is 97 g whole milk and 3 g vinegar with only water removed, so
all the lactose stays in: 22.46 g carbohydrate and 23.33 g sugar per 100 g. Real paneer loses most lactose in the
whey. Energy depends on that carbohydrate, and protein, fat and sodium come from the same whole-milk model with
no independent public-domain source, so all six are withheld. Fiber (0) and FPED added sugar (0) are kept: neither
ingredient contains any. The 21 V2 nutrients come from the same whole-milk model, so they are withheld for the
same reason (second row of `withheld-values.csv`, approved by the product owner, 22 Dec 2026).

*Candidate source, not used yet (addition A6).* The UK's Composition of Foods Integrated Dataset (CoFID 2021, McCance
and Widdowson) lists a paneer averaged from 9 samples. As [republished by Patient.info](https://patient.info/nutrition/foods/cheese-paneer),
per 100 g: 328 kcal, protein 26 g, fat 25 g, carbohydrate 0.9 g, sodium 19 mg, calcium 537 mg. The low carbohydrate is
what draining the whey should give. The [dataset's page](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid)
gives the Open Government Licence v3.0, which needs attribution. Before use: read the values in the dataset itself, check
its units and methods against USDA's, add the attribution, and get the product owner's approval for a non-USDA source.
India's [IFCT 2017](https://nin.res.in/ebooks/IFCT2017.pdf) does not allow reuse in an electronic product without written permission.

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
