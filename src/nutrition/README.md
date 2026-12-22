# Nutrition engine

Pure TypeScript calculations, with no UI, storage, network or clock of its own. It turns the bundled food and
recipe data into amounts, recipe servings, meal and day totals, target outcomes and averages. Screens and
storage (later milestones) call it; it never calls them. Import from `src/nutrition/index.ts`.

## Rules, where they live, and the tests that prove them

| Rule (V1 spec, "Calculations" unless noted) | Implementation | Tests |
|---|---|---|
| 1. Base: database foods per 100 g, custom foods per serving, recipes per serving (and per 100 g with a cooked weight) | `food.ts` `databaseFood`, `customFood`; `recipe.ts` `recipeItem` | `amount.test.ts`, `recipe.test.ts` |
| 2. grams = quantity × grams per unit; nothing invented | `amount.ts` `resolveAmount`, `availableUnits` | `amount.test.ts` |
| Practical portions table: Weighed or Estimated grams (default Estimated), Database measure, Label measure, Serving, Your measure; no bowls (no cited reference volume exists) | `amount.ts` `AmountBasis` | `amount.test.ts` |
| 3. Recipe total, per serving, per 100 g | `recipe.ts` `calculateRecipe` | `recipe.test.ts`, `realData.test.ts` |
| 4. Unknowns: "at least" with a missing count, "unknown" when all are unknown | `nutrientValue.ts` `sumAmounts` | `nutrientValue.test.ts`, `realData.test.ts` |
| 4. Targets: a minimum can be met by a lower bound; maximum and range not judged while data is missing (with clarification 5) | `targets.ts` `evaluateTarget` | `targets.test.ts` |
| 5. Snapshots per gram or per serving; rescale with the amount; never change with the source | `snapshot.ts` | `snapshot.test.ts` |
| V2: every supported nutrient follows the same rules (unknown, zero, scaling, recipes, day totals) | all of the above | `nutrients29.test.ts` |
| V2: compact stored nutrients: number, `null`, `[value, missing, estimated]`, or left out when not recorded | `compactNutrition.ts` | `compactNutrition.test.ts` |
| 6. Full precision; round only for display | `rounding.ts` `displayValue` | `rounding.test.ts` |
| 7. Local date; no future dates | `dates.ts` | `dates.test.ts` |
| Meal and day totals | `totals.ts` | `totals.test.ts` |
| Progress: Logged or No entries; average logged intake over logged days | `totals.ts` `dayTotal`, `progress.ts` | `progress.test.ts` |
| Edge cases: large-amount warning | `amount.ts` `isLargeAmount` | `amount.test.ts` |
| Added sugar (spec "Nutrients, goals and targets"; technical plan, FPED method) | `recipe.ts`, `data/curated/added-sugar-reviews.csv` | `recipe.test.ts`, `data/scripts/dataset.test.ts` |

## The nutrient value

Every calculated nutrient is a `NutrientAmount`:

- `value`: the known amount at full precision. Exact when `complete`, a lower bound when `partial`, `null` when `unknown`.
- `status`: `complete`, `partial` ("at least") or `unknown`.
- `missing`: how many items of the sum lack data (an ingredient in a recipe, an entry in a meal or day, a day in an average).
- `estimated`: any known part is estimated. It is separate from `status`, so "Estimated" and "at least" never mix.

`null` is never turned into 0. A genuine 0 is `complete` and not missing. A total of no items is refused: a day
with no entries has `nutrition: null` and the state `no-entries`, never a total of 0.

## Approved clarifications (product owner, 18 Dec 2026)

These refine the V1 specification. Where the specification is silent or the product owner refined it, the rule
below applies.

1. **Rounding (decision 1).** Calories, protein, carbs, fat and sodium: whole numbers. Fiber, total sugar and added
   sugar: one decimal under 10 g, whole numbers from 10 g. Complete values round half up. Partial ("at least")
   values round **down** at the same precision, so "at least" never overstates the known amount. Unknown values
   have no number. Targets and averages use unrounded values.
2. **Added sugar (decision 2).** Each ingredient's added sugar comes from exactly one source, so nothing is counted twice:
   - a reliable existing value: the FNDDS food's FPED value (Estimated);
   - a reviewed "no added sugar": a plain single ingredient listed as `none` in
     `data/curated/added-sugar-reviews.csv`, stored as a genuine 0;
   - an ingredient used as an added sugar: flagged `countsAsAddedSugar` (or reviewed as a `sweetener`), so its
     total sugar is its added sugar, replacing any other value;
   - otherwise unknown, which makes the total "at least". An unflagged ingredient is never assumed to be 0.

   Naturally occurring sugar (milk, fruit, vegetables) is never added sugar, and withheld or conflicting FPED
   values stay unknown. A reviewed zero is never inferred for a food whose USDA name suggests it may be sweetened,
   flavored or mixed (the build refuses it). People never see USDA or FPED terms: the engine needs no new input
   from them.

   **Approved specification clarification (product owner, 18 Dec 2026): reviewed added-sugar values.** Verified
   zero added-sugar values apply both to foods logged on their own and to recipe ingredients. They are the app's
   own review, not USDA data, and the distinction is kept as provenance metadata: in the data,
   `sources.addedSugar = "review"` with `reviews.addedSugar` (status and reason); in the engine,
   `addedSugarProvenance` on every item, snapshot and recipe ingredient (`usda-fped`, `reviewed-no-added-sugar`,
   `reviewed-sweetener`, `label`, `recipe` or `unavailable`). Screens must not present a reviewed value as
   supplied by USDA. Foods whose added sugar is `unavailable` keep the spec's limited-data note. The 45 reviewed
   foods (44 with no added sugar, plus table sugar as a sweetener) are every SR Legacy ingredient of the 18
   reference recipes; every other SR food stays unavailable.
3. **Large-amount warning (decision 3).** Informational and non-blocking. It applies above 5× an explicitly
   defined serving: a custom food's serving or a recipe's serving. Database foods have no defined reference
   serving in the data, so they never warn. Recipe ingredient quantities are never warned.
4. **Average logged intake (decision 4).** The denominator is every logged day in the range, including days whose
   value for the nutrient is unknown. Days with no entries are left out. Some days partial or unknown, at least
   one known: a partial lower bound (sum of known amounts ÷ logged days) with the number of days missing data.
   Every logged day unknown: unknown.
5. **Targets with missing data (refines rule 4).** Minimum: met when the total, or its lower bound, reaches it; a
   partial total below it is *undetermined*. Maximum and range: judged only on complete totals, except that a
   partial total whose known amount is already above the maximum is a *confirmed exceedance* (`above`, with
   `fromLowerBound: true`). Any other partial or unknown total is *undetermined*, never "within" or "below". A day
   with no entries gives `no-entries`, so no bar is drawn and 0 is never shown as an achievement.
6. **Meal and day rounding.** Day totals are summed from full-precision entries. Rounded meal totals can differ
   from the rounded day total by more than one display step, because each meal can be off by up to half a
   step and these differences accumulate (three meals of 0.4 g fat show 0 g each; the day shows 1 g). Screens
   show the engine's day total, never a sum of rounded meals. This corrects the plan's earlier claim.
7. **Estimated.** Estimated grams, FPED values, substituted ingredients and recipes are Estimated. Recipes default
   to Estimated (as every reference dish is labelled). Database measures, label measures, servings and personal
   units ("Your measure") are not marked Estimated on their own.
8. **Recipe weights.** Per 100 g, grams and personal units exist for a recipe only with a measured cooked weight;
   one serving then weighs cooked weight ÷ servings. A serving weight alone is not used.
9. **Input validation.** Quantities, servings, gram weights, nutrient values and targets must be finite. Quantities,
   servings, weights and targets must be above 0 (fractions allowed), nutrient values at least 0, and a range's
   minimum below its maximum. Safety bounds in `validate.ts` (`LIMITS`) stop typing errors and overflow; they are
   not nutrition rules. Invalid input throws `NutritionInputError`; no result is ever NaN or infinite.
10. **Dates.** An entry keeps the local calendar date it was logged on as a `YYYY-MM-DD` key, never re-derived
    from a timestamp, so time zones and daylight saving cannot move it.
11. **Floating point.** Comparisons ignore relative differences below 1e-9 (binary noise, such as
    0.1 + 0.2). Display rounding treats values within 1e-9 of a step as on it. Long sums use compensated summation.
12. **Partial zero lower bounds.** A partial total whose known part is 0 (for example, added sugar in a recipe
    where every ingredient with data has none and two have no data) is kept internally as `value: 0`,
    `status: "partial"` with its missing count, never rounded away or turned into unknown. The eventual UI may
    word a displayed lower bound of 0 as "Incomplete data" instead of "at least 0 g"; that wording is a UI
    decision for a later milestone, and `displayValue` already returns what it needs (`kind: "at-least"`,
    `value: 0`, `missing`).

## Hand-worked examples (real bundled data)

Values per 100 g come from `public/data/foods.json`. Each example is a test.

- **2 medium rotis** (`fndds:51300175`, 299 kcal per 100 g, "1 medium chappatti or roti (7")" = 40 g):
  2 × 40 g = 80 g; 299 × 0.8 = **239.2 kcal**, Database measure, shown as 239.
- **Masala chai, 1 serving** (the recipe makes 1): tea 100 g × 1 + milk 50 g × 61 + sugar 8 g × 387 +
  ginger 2 g × 80 + cardamom 0.3 g × 311, all ÷ 100 = 1 + 30.5 + 30.96 + 1.6 + 0.933 = **64.993 kcal**, Estimated,
  shown as 65. Added sugar: only the flagged table sugar, 8 × 99.8 ÷ 100 = **7.984 g** (shown 8.0), counted once.
  Total sugar: 0 + 2.525 + 7.984 + 0.034, cardamom unknown = **at least 10.543 g**, 1 missing, shown "at least 10".
- **Pesarattu, 1 serving** (makes 4): (694 + 91.25 + 8 + 2.4 + 7.5 + 32 + 0 + 176.8) ÷ 4 = **252.9875 kcal**,
  complete, shown as 253. Added sugar complete 0 (every ingredient reviewed).
- **Gongura pachadi, 1 serving** (makes 8): gongura leaves and asafoetida have no data.
  (265.2 + 25.92 + 22.35 + 10.16 + 3.23 + 3.75 + 0) ÷ 8 = **at least 41.32625 kcal**, 2 missing, shown "at least 41".
- **Paneer, 100 g** (`fndds:14110050`): energy withheld, so **unknown**; fiber a genuine **0 g**.
