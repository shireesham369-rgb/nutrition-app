# Nutrition app V1 implementation specification

> Markdown copy of the approved source: https://claude.ai/artifact/FZTJGnregxsQTcSyzSRe7y (copied 18 Dec 2026). If this copy and the source differ, the source wins.

This is the single authoritative specification for building V1, finalized on 18 Dec 2026. Where it differs from any earlier document, it wins. The research analysis, product definition, logging spec, wireframes and gap analysis are historical references only.

## Product principles and scope

V1 helps people understand how their everyday food choices relate to their own nutrition goals, without overwhelming them with data. The core loop is: set personal goals, record food, understand nutritional contributions, monitor progress, and make informed choices.

**Guiding principle: track once, reuse effortlessly.** Logging should get easier the more someone uses the app, through simple deterministic rules on their own history.

**Rules that apply everywhere**

- Missing nutrient data is never treated as zero. It shows as “unknown”, or as an “at least” lower bound.
- Estimated values (portions or nutrients) are visibly distinguished from known ones.
- Calorie counting and weight loss are not assumed. Nutrients and targets are the person’s own choice.
- Targets are optional, and the person always enters them. The app may show a cited general reference, labelled as not personal, but never generates a target.
- There are no health scores, meal completion scores or required day completion.
- Logging works for today and past dates, never future dates.
- Editing anything in My Menu never changes past entries.
- My Menu is optional. Core logging never depends on it, and only flows that use saved items need saved items.
- Meal tags organize; they never restrict logging.
- No unnecessary confirmation screens. Recovery uses Undo instead.

### In V1

- Onboarding: goal, nutrients and optional targets.
- Profile and settings: goal, nutrients, targets, calorie visibility, meal slot names and times, and data export and delete.
- Home, with Nutrition Details.
- Log diary and food search.
- Food details with practical portions.
- My Menu: saved meals, recipes and custom foods.
- Repeat previous meal and multi-food logging sessions.
- Progress: week and month views.

### Not in V1

- Barcode scanning, AI photo recognition, voice and natural-language logging.
- AI coaching.
- Advance meal planning. The Meal Planner wireframes are kept for V2.
- Automatic tag suggestions, advanced tag management and custom meal categories.
- Skipped-meal tracking, completion scores and health scores.
- Nested recipes (U5).
- Updating past entries after editing a source item (U4). Energy and weight check-ins, deferred to V2 (replaces D4).

## Navigation and screens

The tab bar has four tabs: Home, My Menu, Log and Progress. Profile opens from the Home header. “Log food” on Home opens food search. The Log tab is the diary.

### Frozen Figma references

The nine screens on the Version 1 UI page in [Figma](https://www.figma.com/design/zEDSkpAGFwn7aFvlqrjY87/Nutrition-App?node-id=1972-208) are the approved visual and interaction reference. When code and Figma disagree on layout or style, Figma wins. When Figma shows superseded behaviour, this spec wins.

| Screen | Holds | Covers flows |
|---|---|---|
| Home (two approved states) | Today’s tracked nutrients, Focus card, meal summary, “Log food” | A, I |
| Log | Day totals, four meal cards with Add food, Save as meal, entry rows | B, E, H, L |
| Food search | Meal and date pickers, Recent and My Menu tabs, quick add with the last portion, Create custom food | A, B, C, G, M |
| Food details | Portion stepper and unit, meal and date, nutrition for the portion, “Today after adding” preview | A, B |
| My Menu | Meals, Recipes and Custom foods, search, tag filters, saved meal cards with + | C, D, F, G |
| Create meal | Name, foods with steppers, add food or recipe, optional tags, meal total | D, E |
| Nutrition Details | Estimated-data note, tracked nutrients, contribution by meal and by food, More nutrients | I |
| Progress | Week and month, day cells (Logged or No entries), trend against the target, averages | J |

### Built in code from existing patterns

- Onboarding and Profile (K).
- Saved meal review sheet (C), and Repeat meal review (L).
- Recipe builder (F) and custom food form (G).
- Entry edit sheet (H) and archived items with restore.
- Month view, empty states, error states and toasts.

## Flows

Every flow ends with the change saved immediately. None has a final confirmation screen.

| Flow | Entry point | Steps | Rules |
|---|---|---|---|
| A. Log from Home | Home → Log food | Search or pick recent → portion → meal → Add → search stays open for more foods → Done → back to Home with updated totals | Uses the selected date, which can change to today or any past date. The meal defaults by time of day (U2). |
| B. Log from the diary | Log → Add food under a meal | Search or pick → portion → Add → search stays open for more foods → Done | The meal and date are preselected from the entry point and changeable with no confirmation. Done returns to that diary section. |
| C. Log a saved meal | My Menu, or the My Menu tab in search | Saved meal → review items and amounts → adjust or remove → Add | Changes apply to this log only. It can be logged under any meal, whatever its tags. Each item becomes its own entry (U3). |
| D. Create a saved meal | My Menu → Create meal | Name → add foods or recipes → quantities → optional tags → Save | Any number of tags from Breakfast, Lunch, Dinner and Snacks, or none. Each item can be removed. |
| E. Save logged foods as a meal | Log → Save as meal on a meal with food | Review foods and portions → name → optional tags → Save | Nothing is re-entered. |
| F. Create a recipe | My Menu → Recipes → Create | Name → ingredients and amounts → servings (required) → optional cooked weight → review per serving → Save | Ingredients are database or custom foods only (U5). The recipe can be logged or used in saved meals. |
| G. Create a custom food | Search (“Can’t find it?”) or My Menu | Name → serving amount and unit → known nutrients → Save, or Save and log | Blank means unknown, never zero. Reusable in logs, recipes and meals. |
| H. Manage an entry | Log → tap an entry | Edit quantity, unit, meal or date, or Delete | The affected day’s totals update. Delete shows Undo. |
| I. Understand nutrition | Home → Today’s nutrition → Details | Breakdown → select a nutrient → contributions by meal and food | Shows minimums, limits and ranges. “See [nutrient] by food” opens that nutrient’s section directly. |
| J. Monitor progress | Progress | Week or month → patterns against goals | Averages count logged days only. It is not a copy of Home. |
| K. Personalize goals | Onboarding, or Profile | Goal → nutrients and order → optional targets → calorie visibility → Save | Changes update Home, Nutrition Details and Progress. History is kept. |
| L. Repeat a previous meal | Log meal card, or the top of search for that meal | Review the source foods and portions → optionally adjust or remove → Repeat | No naming or saving needed. Copies are new entries. See logging rules. |
| M. Multi-food session | Any entry to food search | Add several foods → Done | Search stays open after each add. See logging rules. |

## Logging interaction rules

### Logging session

- **Session:** every opening of food search starts a session, with one meal and one date. Changing either in the header applies to later additions.
- **Quick add (+):** logs the food at its last logged portion, which the row shows before tapping (for example “Last: 1 cup (195 g)”). Search stays open, a toast reads “Added [food] · [portion]” with Undo, and a counter shows “[n] added”.
- **No previous portion:** the row has no +. Tapping the row opens portion selection, which always applies when a row is tapped.
- **Add from details:** returns to the same session.
- **Done:** returns to the originating screen. It adds nothing, removes nothing, and never implies the meal or day is complete. Leaving by back or swipe keeps all additions.
- **My Menu inside a session:** uses the session’s meal and date. Opened from the tab bar, + on a saved meal opens the review with meal and date selectors.

### Repeat a previous meal

- **Source:** the most recent earlier meal in the same category, before the selected date. The destination meal is never its own source.
- **Review:** shows each food with its previous portion. The person can repeat all, or adjust and remove foods first.
- **Result:** each food becomes a new entry. The source entries are never changed.
- **Snapshot rule:** a repeat behaves like logging the same items again today. Each new entry takes its nutrition from the source item's current version, the same way quick add and saved meals do, and stores a fresh snapshot.
   - If a food or recipe was edited since, the review row shows a neutral "Updated since [date]" note, so the person sees that the values differ from last time.
   - Archived items still hold their data, so they repeat normally.
   - If the previous unit no longer exists on the item (a removed personal unit), the review falls back to the same gram amount, or to portion selection when no gram weight exists.
   - Only when a source item has been permanently deleted does the repeat copy the historical snapshot, marked "Values from [date]".

### Duplicates (approved 18 Dec)

- **Accidental duplicates are blocked technically.** Each add or repeat action carries one action id. The add button is disabled while the write is pending, and the storage layer ignores a second write with the same action id. This covers rapid taps and repeated requests.
- **Intentional repeats are always allowed.** When the destination meal already contains the same food, or every food of a meal being repeated, a neutral “Already logged in Lunch” indicator appears, and the action reads “Add again”. There is no blocking dialog.
- **Undo** removes only the entries created by that one action, which is one food for a quick add or every food from one repeat. It never touches other entries.

### History-based ordering

Ordering is deterministic and on-device, and it never auto-logs or changes tags.

1. With an empty query, “Recent in [Meal]” comes first: foods logged in that meal in the last 30 days, ordered by count, then by latest use.
2. Next is “Recent”: other foods from the last 30 days, ordered by latest use.
3. My Menu items follow, and everything else is reachable by search.
4. With a query, text match comes first. Among equal matches, foods with history come first.

## Nutrition and personalization rules

### Nutrients, goals and targets

- **V1 nutrient set:** calories, protein, carbs, fat, fiber, total sugar, added sugar and sodium. Total and added sugar are separate. Added sugar is optional and never pre-selected. USDA data covers it for prepared foods (FNDDS, through FPED) but not for basic ingredients, so it shows a limited-data explanation. Total sugar is never substituted for it, and missing values are never zero.
- **Goal suggestions:** the goal only pre-selects suggestions, and these are hypotheses to test.

| Goal | Pre-selected nutrients |
|---|---|
| Lose weight | Calories, protein |
| Build muscle | Protein, calories, carbs |
| Maintain weight | Calories, protein, fiber |
| Eat healthier | Fiber, sodium |
| More energy, or Custom | None |

- **Choice:** the person adds, removes and reorders nutrients at any time.
- **Targets:** each nutrient has one target type: none, minimum, maximum or range. Values are entered by the person.
- **Display:** the top two nutrients appear on compact food and meal rows. All chosen nutrients appear in details, and the rest sit under More nutrients.
- **Calorie visibility:** a Profile preference. When off, calories are hidden from every user-facing view, including previews, charts and Focus messages, but available data is still stored.
- **History:** every entry stores all available nutrients, so changing choices never loses history.

### Calculations

1. **Base:** database foods are per 100 g. Custom foods are per serving, with a gram weight when known. Recipes are per serving, and also per 100 g when cooked weight is entered.
2. **Conversion:** grams = quantity × grams per unit. No conversion is ever invented.
3. **Recipes:** total = the sum of ingredient amounts. Per serving = total ÷ servings. Per 100 g = total ÷ cooked weight × 100.
4. **Unknowns:** a sum including an unknown is “at least” [value], with a count of the items missing data. Unknown for every item means “unknown”. A minimum can be met by a lower bound. A maximum or range is not judged while any value is unknown.
5. **Snapshots:** an entry stores its nutrients per gram or per serving at logging time. Changing the amount rescales it. Editing or archiving the source never changes it.
6. **Rounding:** store full precision and total before rounding. Display whole numbers for calories, protein, carbs and fat, and one decimal for fiber under 10 g.
7. **Dates:** an entry takes the device’s local date and can be moved to any non-future date.

### Practical portions

| Unit | Offered when | Shown as |
|---|---|---|
| Grams | The food has a gram basis | Weighed, or Estimated when the person estimates the grams (they choose; the default is Estimated) |
| Cups, tbsp, tsp | The database gives a gram weight for that measure of that food | Database measure |
| Pieces, slices | The database or a label gives a gram weight per piece | Database or label measure |
| Serving | The food, recipe or custom food defines one | As defined |
| Bowl (S, M, L) | Only with a cited reference volume and that food’s own conversion | Estimated |
| Personal unit (U6) | The person defines it for that food, and for recipes only with cooked weight | Your measure |

Grams do not imply a measured quantity. Every entry records whether its amount was weighed or estimated. Entries in estimated amounts or units carry an “Estimated” marker in rows and totals.

### Progress

- **Days:** each day is “Logged” (any entries) or “No entries”. Completion is never inferred.
- **Charts:** include every logged day, partial or not.
- **Averages:** “Average logged intake” over logged days only. The number of days is shown, with the note “Incomplete logging may affect results”.
- **Short history:** individual logged values always show immediately. The trend visualization appears only from 3 logged days in the range, a threshold to validate.

## States, edge cases and acceptance criteria

### Empty states

| Where | Message |
|---|---|
| Home, nothing logged | Prompts “Log food”, and shows targets with no bars. Never shows 0 as an achievement. |
| Log, empty meal | “Add food”, plus Repeat when an earlier meal in that slot exists |
| My Menu → Meals | “Foods you often eat together. Log them in one tap.” |
| My Menu → Recipes | “Dishes you make from ingredients, logged per serving.” |
| My Menu → Custom foods | “Foods not in the database, entered from a label or package.” |
| Search, no match | “Create custom food” and “Create recipe”. Never a dead end. |
| Progress, no logged days | Explains that patterns appear once food is logged |

### Edge cases

- **Archived items:** hidden from search and My Menu, restorable from “Archived”, and their history is kept.
- **Logging an archived source:** a past entry stays valid. Repeating a meal that contains one still copies its snapshot.
- **Moving to a future date:** blocked, and the date picker disables future days.
- **Long food names:** wrap to 2 lines, then truncate. Foods without images use initials.
- **Custom food with a non-gram serving:** it logs by servings only until a gram weight is added.
- **Very large amounts:** a non-blocking warning above 5× the reference serving, only when a reliable reference serving exists and the person is logging their own consumption. Recipe ingredient quantities are never warned.
- **Storage failure:** an error toast. Nothing is shown as saved unless it was written.

### Acceptance criteria

1. No screen ever shows 0 for an unknown value. Every partial total reads “at least” with a missing-data count.
2. Editing or archiving a food, recipe or meal leaves every past entry’s nutrition unchanged.
3. A rapid double tap on +, Add or Repeat creates one set of entries.
4. Adding the same food twice on purpose creates two entries.
5. Undo after an action removes exactly the entries that action created.
6. Done never creates, removes or marks anything.
7. Search, saved meals and Repeat always use the session’s meal and date, and nothing logs to a future date.
8. Saved meals with any tags, or none, can be logged into any meal.
9. Progress averages count logged days only and are labelled “Average logged intake”.
10. Core logging (flows A, B, G to M) works with an empty My Menu. Only flows that use saved items, such as C, need them.
11. Screens match the frozen Figma references on layout, components, tokens and type styles.

## Dependencies, open choices and superseded requirements

### Technical dependencies (approved 18 Dec)

1. **Food database evaluation.** This covers food coverage (including Indian ingredients), household portion weights, the availability of added sugar (U7), and familiar names and synonyms for the 200 to 300 most common foods (U9).
2. **Entry data model.** Each entry holds: food reference, quantity, unit, gram weight, amount source (weighed, estimated, database measure, label measure or personal unit), nutrition snapshot (unknown stored as null), meal, date, action id and creation time.
3. **Local storage.** IndexedDB, indexed by date and meal, and by food and last-logged time, for history ordering and repeat suggestions.
4. **Undo.** It is scoped to one action id, held for the session. It is not a general edit history.

### Approved choices (18 Dec)

- **Repeat meal** is available from the Log meal card and from the top of food search for that meal.
- **Calorie visibility off:** calories are hidden in every user-facing view: Home, Focus messages, rows, details, previews, Nutrition Details, Progress charts and averages. Available calorie data is still stored.
- **Short history:** individual logged values show immediately. The trend visualization appears from 3 logged days in the range. The threshold is a UX hypothesis to validate.
- **Large amounts:** a non-blocking warning at more than 5× the reference serving. It applies only when a reliable reference serving exists and the person is logging their own consumption, never to recipe ingredient quantities.

### Superseded requirements (do not build)

| Earlier requirement | Replaced by |
|---|---|
| D2: four day states, and the optional “Is today fully logged?” prompt | Logged and No entries only. Mark complete is removed. |
| U1: unconfirmed days count in averages | Average logged intake over every logged day |
| Three tabs plus a floating global Log action | Four tabs. “Log food” on Home opens search. |
| “My Foods” | My Menu |
| Return to the diary after each food | A continuous session with Done |
| The earlier wireframes and visual explorations | The nine frozen Figma screens |

D4 (optional energy and weight check-ins) is also superseded: check-ins are deferred to V2. The Home energy card in the earlier explorations is not built.

### Historical references

These are kept for context only:

- [Research analysis](https://claude.ai/artifact/Czsu9gxcqTSmT9gswNgfaK)
- [Product definition](https://claude.ai/artifact/9YDbB2yw5RRCd8CVp4HYRe)
- [Logging and My Menu spec](https://claude.ai/artifact/JgvX9qMsiSKadcRRL4yGV2)
- [Gap analysis](https://claude.ai/artifact/Xb59eyPdDihSwtqh6jnczc)
- [Wireframes canvas](https://claude.ai/artifact/AefE1Dxf412Tsy9qciwbs7)

