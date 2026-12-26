# Nutrition app V2 feature plan

> Copy of the product owner's approved V2 feature plan (added 20 Dec 2026, text unchanged below the additions). The approved milestone plan is https://claude.ai/artifact/38F6492WtVXV89McEcYkKE. If this copy and the approved source differ, the source wins.

## Requirements added after approval

Approved by the product owner on 22 Dec 2026, after reviewing milestone 1. They add to the plan below and win where the two differ.

### A1 — Damaged V1 data recovery (mandatory before the V2 public release)

- People can recover all their valid data. Damaged entries are kept separately. Nothing is deleted, changed or lost silently.
- The app says what was recovered and what was set aside, and backups include the entries set aside.
- Proposed place: milestone 3, with data settings (F13). Milestone 6 cannot finish without it.
- It needs a place in storage format 2, which can still change until release.

**Acceptance:** every valid entry, saved item, goal and setting is usable after recovery with unchanged values; every damaged record is still stored exactly as it was, is listed, and survives a backup and restore; an interrupted recovery changes nothing.

### A2 — Honest Progress averages (milestone 2)

- An average leaves out days where the nutrient is entirely unknown. This replaces the V1 rule that every logged day counts (spec rule 9 and `src/nutrition/progress.ts`).
- Partial days are clearly told apart from complete days. An average that includes a partial day stays "at least".
- Data coverage is always shown, for example "based on 5 of 7 logged days, 2 partly known".
- No target achievement or insight is shown unless the known data supports it.
- To settle in the milestone 2 plan: whether the three-day trend minimum (F12) counts only days with known values.

**Acceptance:** V1 days with no value for a nutrient never lower its average; a range where every day is unknown shows "unknown", never 0; complete, partial and unknown days are distinguishable without colour and by screen reader; target counts name the days that could not be checked.

Added by the product owner on 22 Dec 2026, after the Android test of milestone 1. A3 to A6 are for design review. **Nothing in A3 to A5 is built until the proposed design has been reviewed and validated with users.** None of it is part of milestone 1.

### A3 — Today and three tabs (preferred direction)

Preferred information architecture:

| Tab | Holds |
|---|---|
| **Today** | Home and Log combined: the day's nutrition summary, then the day's meals as expandable cards |
| **My Menu** | Saved meals, recipes and custom foods |
| **Progress** | Trends and averages over time |

- Today shows any date, not only today: historical date navigation is preserved.
- Each meal card expands on its own and gives direct access to logging (including quick logging), editing, deleting, repeating and saving a meal.
- Custom meal categories are preserved (F05).
- Before implementation: propose the design, review it with the product owner, then validate the information architecture with users.

**Acceptance (design stage):** the product owner has reviewed the design; users have found logging, a past day, a repeated meal and all nutrients in it; findings and changes are recorded.

### A4 — Core nutrition is always shown

- **Changed by the product owner on 24 Dec 2026:** the core nutrients in Today's nutrition are calories, carbohydrates, protein and fat, in that order. Fiber moves to Additional Nutrients (A8) and has no permanent row in the summary. This replaces "fiber" as a core nutrient in the Today overview below (F03).
- Core nutrient totals (calories, carbohydrates, protein, fat) show even when the person has chosen no priority nutrients.
- Calorie visibility is respected: when it is off, calories are left out here too.
- Personalization highlights relevant nutrients. It never hides other nutrition information.

### A5 — All vitamins and minerals stay available

- The comprehensive vitamins and minerals view is preserved and can be opened whatever the person's goal or priorities.

### A6 — Reliable data for paneer

- Paneer's 27 withheld values stay unknown until a reliable source is approved. Nothing is invented or substituted.
- Candidate found: the UK's Composition of Foods Integrated Dataset. Details and open checks are in `data/NUTRIENT_MAPPING.md`.

The same review confirmed A1 (damaged data recovery before launch) and A2 (incomplete coverage in averages and insights).

Approved by the product owner on 23 Dec 2026, with the V2 roadmap (https://claude.ai/artifact/NkMoNcnjUsp1ftMgi2b5R4). These settle the open points above and win over them where they differ.

### A7 — Today is validated in a preview

- Today is built in a preview only. **Layouts are reviewed first**, and the full screen is not built until the product owner has approved one. Option D2 was approved for the full build, in preview only, on 24 Dec 2026. **Option C3 replaced it on 26 Dec 2026** and is built in the preview, with the refinements listed under it. The options were:
  - Option A: core nutrition, Additional Nutrients, meal cards.
  - Option B: core nutrition, meal cards, Additional Nutrients.
  - Option C (grouping approved as the preferred structure, 23 Dec 2026; the full screen is not approved): one Today's nutrition card holds core nutrition, the All nutrients link, a subtle divider and a compact Additional Nutrients section. Meal cards, Manage meals and the supportive insight follow.
  - Options D1 and D2: Option C's structure with a clearer nutrition summary. D1 shows calories as a ring, D2 as a large number over a bar. Both put protein, carbs and fat side by side and show meal card values in columns. **D2 is preferred (24 Dec 2026)**, with fiber in Additional Nutrients. The full build was approved from its updated preview.
  - Option C2 (**for review**, 24 Dec 2026): a refined Option C asked for by the product owner. One olive header holds the date, a calorie gauge with what remains, three macro cards and Additional Nutrients; compact meal cards with icons follow. It is a layout only, in the showcase. The working Today screen stays on D2, and nothing is built from C2 until it is approved. Its nutrient colours, icons and Add button are proposals too (`docs/review/v2-m2a-layouts/README.md`).
  - Option C3 (**approved 26 Dec 2026**, with its deeper sage gradient; the visual direction is frozen): a calmer C2, asked for by the product owner. It changes these points:
    - **Order of information.** First view: date, calories left, carbs, protein and fat. One tap: fiber and the chosen vitamins and minerals; a meal's carbs, protein, fat, fiber and foods. Two taps: every nutrient of the day or of one meal, and each food.
    - **Collapsed meal cards** show the icon, name, calories, expand mark and Add only (the number of foods when calories are hidden). To be validated with users, because earlier testing showed demand for meal-level nutrients.
    - **Estimates** are not marked in Today's summary or on collapsed meals. Open meals, Nutrition details and foods keep the mark. This narrows the rule that estimates are always visibly distinct.
    - **Estimated insight percentages** say "about": "You've reached about 60% of your protein target." (product owner, 26 Dec 2026).
    - **Rounding:** a day's total may differ from its rounded meals by rounding alone. A difference of 1 kcal is accepted (26 Dec 2026).
    - **"limit" and "at least"** stay on macro cards where the numbers alone would mislead (26 Dec 2026).
    - **The calendar opens right below the date** (product owner, 26 Dec 2026): over the page, not dimmed, with the chosen day, today and days with food marked, future dates off and Go to today on past days. It is a bottom sheet only on small screens or with large text. Other date pickers keep their sheet.
    - **Nothing logged** shows 0. A value that is not available says "unknown", and a partial total says "at least" with the number of foods that have unknown values.
    - **The insight** also shows for a past day, in the past tense.
    - **Date navigation** (final refinement): the title, and below it the date between its two arrows as one group, with no box around it. The date opens the calendar. Profile stays apart on the right.
    - **Additional Nutrients** (final refinement): the whole row opens the section, with only the expand mark on its right. Choose nutrients and View all nutrients are at the bottom of the open section.
    - **The Add button** is beside the tabs on every tab screen. It logs to the day being viewed on Today and Nutrition details, and to today elsewhere.
- Progress marks are never red only because a target has not been reached yet.
- Nutrition details uses the same bar colours and outcome wording as Today (24 Dec 2026).
- Open meal cards show carbs, protein, fat and fiber, then View all nutrients and the foods. Closed ones show calories only (C3, 26 Dec 2026). Whether people find the nutrients of a meal is tested with users before M2a is approved (test script: https://claude.ai/artifact/4XYqPeQhstre8QxqK9KwGN).
- Additional Nutrients is closed at first, each nutrient can be opened, and opening or closing the section never changes the meal cards. Calorie visibility and the unknown, partly known and estimated markers apply as everywhere else.
- Users then try the working preview (A3). Nothing merges without the product owner's approval.

### A8 — Additional Nutrients

- A named section on Today. Its default selection is fiber (added 24 Dec 2026), vitamin C, vitamin D, calcium, iron, magnesium and potassium.
- **People can choose which nutrients appear in it.**
- Goal-relevant nutrients come first, once the product owner has approved which nutrients each goal highlights and the evidence for them.
- The full nutrient list is always reachable, and nutrient details never need Settings.
- Core nutrients stay visible even when no priority nutrients are selected (A4).

### A9 — Trends and insights

- The three-day trend minimum counts only days with a known or partly known value. Entirely unknown days are left out.
- Partly known values are clearly distinguished, and data coverage is shown.
- Incomplete data never produces a deficiency or insufficient-intake insight.
- Supportive insights also appear on Progress, not only on Today.

### A10 — Goals

- Losing, maintaining and gaining weight exclude each other. Every other pair is allowed, including building muscle while losing weight.
- A custom goal never produces nutritional recommendations that have no support.

### A11 — Deleting

- **My Menu:** a deleted item leaves My Menu. Past entries stay, and saved meals and recipes that use it keep working.
- **Meal categories can be deleted safely**, as well as created, renamed, reordered, hidden, archived and restored (F05). Past entries are never moved or removed.
- **Approved by the product owner on 24 Dec 2026:** a deleted category is removed for good from future meal lists once Undo is gone, with these safeguards. Archive and Hide keep a category to bring back later.
  - A clear confirmation comes before deletion, and explains that Hide is the reversible alternative.
  - Past days keep the category's name, food entries, portions and nutrient totals.
  - The last active category cannot be deleted.
  - Saved meals and repeating a meal keep working.

### A12 — Review tools stay in the showcase

Added by the product owner on 24 Dec 2026, for the full Today build.

- Layout comparison controls, demo state switches and simulation settings exist only in the design showcase. They never appear on the actual Today screen or in the production app.
- The actual Today screen shows its populated, empty, historical and incomplete-data states by itself, from the person's own data.

**Acceptance:** the app never imports the showcase; the production build contains no showcase page, control or demo state; each state is tested on the actual screen from stored entries.

---

# Nutrition App V2 — Product requirements and feature plan

**Status:** Approved V2 product direction and differentiation priorities; implement in small, reviewed milestones. Technical validation gates remain pending.  
**Release:** V2.0, followed by incremental V2.x updates  
**Audience:** Product designer and development assistant

## 1. Objective and boundaries

Improve a working offline-first nutrition tracker so users can understand their personal nutrition needs, log everyday food easily, reuse their usual foods and meals, and inspect meaningful nutrient information without feeling overwhelmed.

**Product vision:** Understand your nutrition, not just track your calories.

**Intended audience:** People who want to improve their everyday eating habits, understand nutrients in the context of their personal goals, and regularly eat or prepare familiar foods. Support weight-related goals where appropriate without making weight change the default purpose of the experience.

### Differentiation priorities (approved)

1. **Primary — meaningful nutrition awareness:** Connect the user's primary and optional additional goal to relevant nutrient information, concise evidence-based insights and the actual logged foods contributing to each nutrient. Let users move from daily summary to a nutrient's meaning, logged amount and food contributors without entering Settings or reading an overwhelming dashboard. This is a core V2.0 outcome, not an optional extra.
2. **Secondary — effortless everyday logging:** Help users record familiar foods, reuse meals and recipes, save selected already-logged foods directly as a reusable meal, and make one-time portion or item changes without changing their original saved content. Batch selection and quantity review are required in meal and recipe creation.
3. **Supporting — flexible personalization:** Allow compatible goals, conditional recommended/manual/skip target paths, customizable meal categories and practical nutrient detail. Keep user control and simple defaults.
4. **Supporting — trust and control:** Explain missing nutrition data and estimates; preserve actual logged quantities and history; keep the core experience offline-first and account-free with explicit backup and recovery limitations.

The differentiators describe the intended experience and the combination of capabilities, not a claim of unique functionality or measured superiority. Optimize the core loop: log → understand relevant nutrition → inspect contributors when desired → reuse effortlessly next time. Do not require AI, meal recommendations, planning, a new dashboard tab or a full app redesign to deliver this value.

Product principles:
- Simple by default; detailed when needed.
- Track once, reuse effortlessly.
- Encourage progress, not perfection.
- Preserve user control, historical accuracy and privacy.

Prioritize the critical problems identified in V1 testing. Do not rebuild the app, redesign unaffected screens, add unrelated functionality or change the existing stack without approval. This plan specifies approved intended behavior. Build directly in the existing application using its design system; review working previews and adjust affected flows before merging. No standalone wireframe or Figma deliverable is required.

## 2. Preserve V1

- Existing React + TypeScript + Vite, Dexie, MiniSearch, PWA, local database and GitHub Pages deployment.
- Existing offline search, data storage, backup/restore, quick add, repeat meal, Undo, duplicate logging safeguards, navigation and performance safeguards.
- Existing brand foundations: Figtree + Newsreader, olive primary, apricot secondary, mapped tokens only, 4-point spacing and 44 pt touch targets. Preserve approved typography sizes and screen baseline (393 pt); do not change them without explicit approval.
- Existing V1 release and user history. Work on a separate V2 branch; use reversible, versioned migrations. Do not replace production until acceptance is complete.
- Existing calorie visibility preference (default on); honor it everywhere calorie values are displayed, including new cards, insights and progress views.
- Avoid paid dependencies and mandatory account creation.

Do a read-only repository inventory first. Verify current schemas, components, tests and existing behaviors rather than assuming implementation details from this plan. Report any discrepancy before editing.

## 3. Scope summary

| ID | Feature | V2.0 priority |
|---|---|---|
| F01 | Welcome, goal selection and conditional onboarding | Must |
| F02 | Personalized and manual nutrition targets | Must; research/calculation gate |
| F03 | Core nutrient cards and direct nutrition details | Must |
| F04 | Practical micronutrient data coverage | Must; dataset audit gate |
| F05 | Meal categories and contextual logging | Must |
| F06 | Food search, preparation state, batch selection and reuse | Must |
| F07 | Personal food library and content lifecycle | Must |
| F08 | Saved meal/recipe creation, save from diary, portions and customization | Must |
| F09 | Custom foods and partial nutrition data | Must |
| F10 | Historical data, corrections and deletion | Must; bulk correction gated on feasibility |
| F11 | Supportive goal-aware insights | Must; minimum meaningful rule-based experience |
| F12 | Daily nutrient contributors and progress | Must for daily contributors; richer period-level contributor analysis is Should |
| F13 | Settings, recovery and preferences | Must for clarity and regression; backup reminders conditional on feasibility |

### Approved UX decisions (implementation baseline)

These decisions are settled; do not re-open them as scope questions unless a demonstrated usability, accessibility or technical issue requires a change.

| Decision | Approved direction |
|---|---|
| Navigation | Three primary tabs: Today (combined Home and food diary), My Menu, Progress. Settings is accessed from the header and contextual actions. |
| Daily nutrition overview | Core calories (when visible), protein, carbs, fat and fiber; compact goal-related nutrient highlights without duplication; direct access to all nutrients. |
| Goals | One primary goal with one optional additional compatible goal, including custom goals; editable later. Emphasize the primary goal without ignoring the additional one. |
| Onboarding | Conditional paths for recommended targets, manual targets or setup later; collect only necessary information and review estimates before applying. |
| Personal library | Unified My Menu with All, Meals, Recipes and Foods filters, search, clear content-type labels and accessible management. |
| Meal categories | Default categories are initially supplied, but all categories can be renamed, reordered, hidden, archived and restored; preserve logged history. |
| Logging/search | One contextual search experience with recent/frequent foods, all content types, previous portions, preparation labels and custom-food fallback. |
| Nutrient details | Dedicated all-nutrients page with scannable groups, direct nutrient-specific details, daily logged food contributors and separate target settings. |
| Nutrition awareness | Required concise, goal-aware insight experience with access to supporting logged data; no unsupported or repetitive advice. |
| Efficient reuse | Multi-item selection and portion review in creation; save selected diary entries as a reusable meal without logging again; one-time customizations do not modify the original. |
| Recovery | Manual export/restore and optional backup reminders if supported; no mandatory account or cloud sync. |

## 4. Functional requirements

### F01 — Welcome, goals and conditional onboarding

- Use one concise welcome screen communicating product value, effortless reuse and local-data privacy. Verify privacy copy against actual implementation.
- Allow selecting a primary goal and optionally one additional compatible goal; either may be custom. Use inclusive primary/additional language rather than presenting this as a restrictive selection limit. The primary goal sets initial emphasis; both inform relevant priorities and insights. Provide clear editing and optional skipping of personalization; allow starting without a body-data questionnaire.
- Goals should include practical general-wellness, muscle-support and digestive/nutritional-awareness intents, alongside applicable weight-related goals. Exact goal labels and the compatibility mapping require design and technical validation; the primary/additional structure is approved.
- Differentiate overlapping goals from incompatible directions such as simultaneous intentional loss and gain of body weight; help the user clarify instead of assuming all muscle-building and fat-loss intents conflict.
- Custom goal text must not automatically produce unsupported medical claims or targets. Let users select measurable nutrient priorities or use manual targets.
- Shared path: goal selection → choose recommended targets, manual targets or skip → relevant steps only → review → start. Explain required fields and allow revisiting choices.
- Do not collect dietary preferences, cooking habits, grocery information or behavioral challenges without a meaningful feature using them.

**Acceptance:** A primary goal alone or with one compatible additional goal can be saved; incompatible directions have clear feedback; custom goals persist; manual/skip routes do not force demographics; goals can be edited later without repeating onboarding.

### F02 — Nutrition targets and personal information

- Guided path collects only inputs necessary to a reviewed calculation method (e.g., age, height, weight, relevant sex/life-stage reference inputs and activity). Use a compact activity choice with clear examples; avoid false precision and double-counting exercise.
- Support metric/imperial entry and consistent unit preferences. No exact date of birth or profile picture is required.
- Explain recommendations as estimates and provide accessible rationale/source information. Review and edit before applying; do not silently overwrite a user's custom targets.
- Manual path accepts supported targets independently of the guided path; users may leave targets unset. Updating personal information or goals offers a reviewed recalculation rather than applying one automatically.
- Weight is an optional profile parameter for suitable calculations, not a mandatory daily tracked metric.
- Calculation gate: before implementing suggestions, document verified authoritative references, target units/types, applicability, uncertainty, eligible adult population, validation rules and safeguards. BMI alone is not an energy requirement calculation. Do not implement unsafe calorie restriction, extreme targets, medical-diet guidance or unreviewed weight-loss calculations. Allow neutral/manual tracking for unsupported life stages or clinical needs; consult qualified professionals for individualized care. No automatic recommendations for unsupported circumstances.
- Standard nutrient reference targets, upper limits and ranges differ by nutrient, age and life stage. Do not treat upper limits as goals to reach; do not invent limits or generalize one range across nutrients. Require verified target semantics before enabling related feedback.

**Acceptance:** Choices are clear, no forced collection on manual/skip, valid units convert correctly, unsupported/missing data prevents unsupported automated estimates, and changes require review. Existing logs/totals are preserved. Exact formulas and tests must be approved separately.

### F03 — Nutritional information hierarchy and navigation

- The Today overview has a stable core: calories (subject to preference), protein, carbohydrates, fat and fiber, with explicit units and logged values. Add a compact personalized goal-related nutrient highlight only when useful; show each nutrient once and visually emphasize relevant core nutrients already present.
- Relevant meal/food cards show at least calories (subject to preference), protein, carbohydrates and fiber. Include fat where space allows without crowding; keep fat available in full details. Avoid displaying a long micronutrient list on every card.
- Standardize reference quantities on comparable search results; distinguish per-100 g values from actual serving values. Show recorded values for actual diary entries and selected serving values for saved items.
- A visible “View all nutrients” action opens date-specific nutrient details, not the Settings/Profile root.
- Nutrient-specific taps (where interactive) have clear affordances and go directly to relevant intake details. A separate, clearly labeled action opens that nutrient's target configuration.
- A dedicated date-specific all-nutrients page uses expandable groups (energy and macros, vitamins, minerals, supported fats and sugars), with essential information first. Full supported data remains available regardless of priority selection; direct nutrient details and separate target editing are available. Individual daily nutrient details must show the logged food contributors when known (see F12), alongside amount, unit, target when configured and coverage limitations. Explain the reason for goal-related emphasis in plain language where supported by reviewed evidence. Highlight chosen priorities on Today rather than introducing dozens of hide/show controls.
- Any unknown value has a consistent symbol plus accessible explanation; a known zero displays 0. Show data coverage and partial totals where applicable. Do not show misleading distributions when key inputs are missing.

**Acceptance:** All requested values are visible without opening the entire Profile; vitamin/mineral lists are discoverable; selecting a nutrient reaches its date-specific detail and known food contributors; goal-related emphasis is understandable; calorie-hidden setting respected; incomplete nutrition never looks complete.

### F04 — Data coverage and provenance

- Audit the current USDA SR Legacy/FNDDS and added-sugar dataset before promising a nutrient list. Identify nutrient IDs, unit conversions, percentage of records with values, source/license, and computation implications.
- Target practical coverage: energy, protein, carbs, fat, fiber, total/added sugar, vitamins A, B group, C, D, E, K, essential minerals (including iron, calcium, magnesium, potassium, sodium, zinc and selenium where supported), saturated/trans fats and omega-3/6 where reliable.
- No commitment to individual amino acids, specialized compounds, advanced ratios or score systems. Include only fields with usable coverage and defensible sourcing; communicate unavailable fields accurately.
- Label database food, reference dish estimates, custom food and similar-food estimates truthfully. Never derive a missing field as zero; preserve existing legitimate zero rules and source provenance.
- Use stable nutrient IDs and consistent internal units; avoid loss of precision in storage; round for display only.

**Acceptance:** Audit and test fixture demonstrate every newly supported nutrient, unit conversion, known zero, missing data, sum/recipe scaling and existing-data migration. Coverage gaps remain explicit. No inaccurate claims of full database coverage.

### F05 — Custom meal categories

- Keep Breakfast, Lunch, Dinner and Snacks as initial defaults. Provide direct management from Settings and a contextual path from the diary.
- Create custom categories (e.g., Pre-workout or Post-workout). All categories, including built-in defaults, support rename, reorder, hide/unhide, archive and restore. Keep future display preferences separate from historical records.
- Active categories appear daily. Hidden/archived empty categories do not appear by default; any category with existing entries stays visible on relevant dates. Use stable category IDs and historical label snapshots to preserve past names and entries; do not move or erase past entries when a category is renamed, hidden or archived.
- Multiple entries in the same category are valid. Preserve their quantities and totals. When repeating a historic meal whose category is unavailable, request an active destination only if the current context does not already determine one.
- Prevent blank/duplicate category names, invalid ordering and an unusable no-active-category state; allow recovery.

**Acceptance:** Custom category persists and can be managed; hiding/archiving preserves prior logs; already-entered breakfast remains visible after hiding; repeat flow selects destination when necessary; totals include all logged foods.

### F06 — Search and efficient logging

- A single contextual search opens from Today, the selected meal category or creation flows. All is the default across database foods/reference dishes, user-created foods, recipes and saved meals; optional Foods, Meals and Recipes filters and clear type labels help narrow results. Preserve destination, selected items and relevant context; no need for users to know storage categories.
- Show recent and frequently logged items using available local history; deduplicate overlapping displays. Prioritize explicit text intent above personalization, and use history to break relevant ties. New users get sensible relevance defaults.
- Prominently display raw/uncooked versus cooked when applicable; reinforce measurement guidance on details. Do not ask every time. Only link alternate preparation entries when reliably related.
- Preserve quick add using last portion, Undo, duplicate safeguard and explicit portion editing. If a previously logged food does not exist, offer contextually accessible custom-food creation without losing query/meal context.
- Search primarily supports recording consumed food. Do not add dynamic nutrient-rich discovery or predictive intake planning into this workflow.
- For both saved meal and recipe creation, multi-item selection is required: support selecting multiple items across changing queries, selected count/review/removal and a persistent selection state. Review quantities as a group; prefill known previous/default quantities visibly and allow adjustment. Never silently imply a prefilled portion is what was consumed.

**Acceptance:** Searching “rice flour” returns relevant exact matches despite a history of cooked rice; cooked/raw labels are clear; multiple selections persist when query changes; selection and portion review are correct; quick add/Undo still work offline; missing food creation returns to current context.

### F07 — Personal food library

- Retain **My Menu** as the unified personal library destination. Provide local search and filters **All**, **Meals**, **Recipes**, **Foods**. Label reusable content explicitly as **Saved meal**, **Recipe** or **Custom food**, with short descriptions at creation entry points. Keep the working name unless preview validation identifies a material issue.
- Explicit task descriptions: save a combination of foods eaten together; create a prepared dish from ingredients; add an individual missing food with known nutrition information.
- Provide consistent access to create, edit, duplicate, delete/archive and reuse. Creation remains accessible in empty and populated states and within relevant search contexts.
- Management actions use consistent visible affordances and accessible labels; don't require hidden gestures.
- Distinguish user-created recipes from database reference dishes. Permit a recipe as an item in a saved meal; prevent invalid recursive relationships.

**Acceptance:** Users find each type and appropriate creation action without assistance; saved content remains reusable; delete/edit discoverable; deletion safeguards work as F10.

### F08 — Saved meals and recipes

- Saved meal: reusable collection of foods or recipes and quantities, representing items eaten together. Create via batch-selection and amount review, show estimated nutrition, then save; optionally save and log once with destination confirmation.
- Provide an explicit, discoverable “Save as meal” action on a nonempty diary meal category. Allow the user to choose which already-logged entries to include, review their recorded portions, give the meal a name and save it to My Menu. Do not require searching for the foods again. Do not save an entire category automatically, log a second copy, replace existing entries or modify logged history. Prefill the actual recorded quantities, not today's default portions.
- Verify the saved meal references and portion conversions against the versions represented by the selected diary entries. If an entry has changed or is unavailable, preserve a reusable snapshot where safely supported; otherwise clearly explain the affected item and invite explicit resolution before saving. Never silently replace historical food or recipe data with newer data. The meal is reusable independently of its source diary entries. Prevent invalid recursive relationships and accidental duplicate saves while allowing intentional separate meals.
- Recipe: ingredient amounts plus portion definition. Support equal servings (including one entire portion) or weight of final prepared dish. When both are known, support both later measurement methods. Do not assume cooked weight equals raw ingredient weight.
- Recipe calculation must use compatible units, known quantities and clearly labeled estimates. Missing ingredients or unavailable nutrients remain partial/unknown, not silently zero. Show estimates and data limitations; do not claim cooking retention adjustment unless supported.
- Keep optional metadata minimal. Cooking notes optional only if straightforward; defer photos, categories, web import and automated recipe extraction.
- Allow creating a missing custom ingredient within the recipe flow; preserve draft and selection state.
- During logging, temporary changes to a saved meal or recipe (portion, remove/add an item) affect today's entry only; never overwrite the original. Offer “Save as new meal” for a reusable variation. Permanent edits to the original are explicit from the library. Saving and logging are separate intents; do not automatically log from Save.
- Keep fast reuse without editing. Safeguard accidental double taps and save-and-log duplication.

**Acceptance:** Multi-item creation retains all items and measurements; recipe portion scales correctly; user can log whole/fractional servings and valid weight portions; temporary customizations preserve original; a new variant saves independently; selected diary entries can be saved and reused without re-entering foods or adding duplicate logs; unselected entries are excluded, recorded portions retained, stale/unavailable references safely handled; historical entries remain unchanged; drafts survive expected navigation.

### F09 — Custom foods, missing ingredients and data validation

- Collect food name and usable serving basis; use separate numeric quantity and unit controls, a custom unit if necessary and optional brand. Do not require packaging-specific information for unpackaged food.
- Accept nutrition per serving or a supported standard unit, such as per 100 g. Convert only where an appropriate weight/volume mapping exists. Do not assume a cup-to-gram conversion for arbitrary foods.
- Show basic nutrients first; allow additional supported values on demand. Allow partial information and save/log with unavailable nutrition when the food and measurable serving basis are known. Distinguish values entered as zero from blank.
- If no reliable food exists, offer explicit estimate from a similar database food or save with unknown nutrition; retain estimate source, avoid automatically substituting an unrelated food.
- Validate units, finite nonnegative nutrient values, positive quantities and physically inconsistent mass totals where comparison is valid. Provide actionable calorie/macronutrient consistency feedback only when sufficient values are known, accounting for rounding, fiber and other energy contributions. Do not falsely warn on partial data.
- Avoid disruptive modals for routine missing fields; use inline explanation, warnings for real inconsistency and errors for impossible values.

**Acceptance:** Partial custom food is saved, logged and clearly labeled; absent protein is not zero, entered zero remains zero; invalid quantities rejected with inline help; estimates show their source; nutrition calculations scale correctly and blanks remain unknown.

### F10 — History, editing and deletion

- Future entries use a new content version after editing. Existing diary entries retain nutrient snapshot, recorded portion, units and contextual category. Do not silently retroactively recompute when ordinary reusable content is changed.
- Deleting/archiving from the library excludes an item from new selections while preserving past logs and references made by existing meals/recipes. Reuse of existing saved content remains functional under clear archived-item rules. Undo where applicable.
- Explicit historical correction is distinct from normal edit. Default to future only. If nutrition was originally wrong, allow review of prior eligible entries, scope selection, consequence preview and confirmation. Preserve the quantity actually consumed; only recalculate from compatible known conversion and intended version. Do not rewrite logs from a different recipe/formulation version. Never force mass correction.
- If bulk correction cannot be delivered safely within V2.0, retain future-only edit and separately allow editing individual logged entries; mark bulk correction as pending V2.x rather than silently approximate. Affected saved meals/recipes require consistent snapshot/version semantics; design and test before applying updates.
- Deleting a diary entry removes only the actual selected record with an appropriate undo/recovery mechanism, not its library source.

**Acceptance:** Editing a reusable item previously logged at 30 g does not change that 30 g record by default; explicit correction preserves 30 g and updates only selected eligible records; editing default serving does not change past consumption; deleting library item preserves past totals and dependent meals/recipes. Migration, rollback, backup/restore and undo preserve integrity.

### F11 — Supportive goal-aware insights

- Use the primary and optional additional goal, user-selected nutrient priorities and available logged data. Primary goal establishes emphasis; both can inform one concise insight. Group shared relevant nutrients rather than repeating a card for each goal.
- Ship a minimum meaningful insight capability in V2.0. Keep Today insights concise, with meaningful acknowledgment when an appropriate target is close or met. A useful insight links to the relevant nutrient detail and, where known, explains the logged foods that contributed. Do not require users to hit exact numbers or encourage excess. Use reviewed mappings and target semantics; a factual description of logged contributions can still be helpful without a personalized target. Do not force extra insights merely to fill space.
- Insight-to-detail flow uses the same selected date and nutrient, with no duplicate cards or extra configuration steps. Example: a user with a muscle-support goal may see a contextual protein observation derived from reliable logged data and open the protein detail to inspect contributing foods. The feature does not prescribe what the user should eat next or rank foods as good or bad.
- Distinguish intake goals, upper limits, ranges and no-target nutrients. Use a validated “close” rule only for appropriate targets; no generic scoring.
- No logged foods is not zero intake. Early-day or incomplete logs do not imply deficiency, failure or how a person actually ate. Use “logged intake” language where appropriate.
- The capability is required, but an individual insight is conditional: if insufficient reliable data, no goal, an unsupported medical context or no new useful information, show a neutral helpful message or no card. Avoid grading food, urgency, health-diagnosis claims and generic repeated advice. Avoid unverified causal claims for custom goals.
- No AI or meal recommendation engine required. Rule-based and deterministic after reviewed target definitions; keep insight copy separate from calculation logic.

**Acceptance:** No-data, early-day, near-target, reached, upper-limit and incomplete-data states communicate accurately and neutrally; insights never recommend exceeding a limit or eating to a strict number; two goals sharing a nutrient do not duplicate it; an applicable insight can open its supporting date-specific nutrient details and known food contributors.

### F12 — Progress and nutrient details over time

- Preserve existing “Average logged intake” concept and minimum three logged days before trend presentation.
- Daily, weekly and existing supported time-range summaries show qualifying logged data, not zero-filled unlogged days. Display number of logged days, incomplete-data qualifications and target changes where relevant.
- Do not apply today's revised targets to past days without labeling the comparison. Decide historical target storage/versioning before introducing target-over-time comparisons.
- Use the same accessible progress structure for all goals; prioritize relevant nutrients and allow viewing all supported details.
- Daily individual nutrient details must identify the main known logged food/meal/recipe contributors for the selected date and nutrient, ranked by their known contribution with amount and unit. Show a short, scannable list (e.g., top three) and a way to inspect remaining contributors when present. Group only when the underlying logged entries and units support it; do not double-count recipe ingredients and their parent recipe or saved meal. Use the recorded portion and archived nutrient snapshot, never silently recompute historical contributions using current food definitions.
- Show known amounts and distinguish missing values from zero. For incomplete totals, clearly label the known subtotal/coverage and do not imply that displayed contributors account for all intake. If no values are known, explain why contributors are unavailable. Do not display percentages of total intake on incomplete data. Respect calorie visibility throughout.
- Keep the first release lean: daily contributors are required wherever the data supports them; aggregation of contributors across weeks or other periods is optional after daily behavior, calculations and history integrity are validated.
- Avoid dedicated weight diary, physique metrics and single health scores for V2.0.

**Acceptance:** Two logged days show no trend; unlogged days are not counted as zero; period filters work; nutrient units and available data consistent; near-target messaging does not distort incomplete data; daily contributor values reconcile to the corresponding known logged total (top items plus remaining known contributions), with clear caveats for missing data, no double-counting and no changed historical portions. No-data and partial-data states remain informative; the user can find which logged foods contributed without opening Settings.

### F13 — Settings and data recovery

- Separate personal information, goals, nutrition targets, nutrient/display preferences, meal categories, data and privacy, and help. Provide contextual direct navigation where needed.
- Existing account-free, offline-first data architecture remains. Explain that data is local and can be lost if a device/browser storage is cleared; provide obvious export/restore access and usable recovery instructions.
- Keep manual backups, existing backward/forward-version behavior and size protections; test V1 backup import and V2 backup restore. Provide opt-in, nonintrusive backup reminders only if technically feasible on the existing offline PWA; support dismissal and opt-out. Do not imply a backup exists unless an export was completed, or promise recovery of data that was never backed up.
- No mandatory cloud account, online sync or paid service in V2.0. Reassess as incremental improvements after architecture and user-need validation.

**Acceptance:** Users locate targets and category management directly; units and visibility preferences respected; backup/restore verifies migration and produces equivalent data; no silent loss or external upload of personal information.

## 5. Approved navigation and screen hierarchy

The primary navigation has three destinations:

- **Today:** date navigation, compact daily core nutrition overview, personalized highlights, direct all-nutrients action, contextual add-food action, and expandable diary categories with actual logged meals and items. Prioritize the diary before conditional supportive goal-aware insights near the end of the page; insight capability is a V2.0 requirement, but display a card only when useful and justified. Show multiple entries in the same category without replacing previous entries. Provide category-level add, repeat and explicit save-as-meal actions where applicable; use existing selected date and category context.
- **My Menu:** one searchable reusable library with All, Meals, Recipes and Foods filters, clear item types, creation, edits, deletion/archiving and reuse.
- **Progress:** period-based logged nutrient trends and details, with existing safeguards.

**Settings** is available through a clearly labeled header entry and direct contextual actions. Separate personal details, goals, nutrition targets, priorities/display, meal categories, data/privacy and help. Nutrient detail and target configuration are distinct destinations.

Supporting screens include contextual food search, food/portion details, creation and review flows, all-nutrients and individual nutrient details, and conditional onboarding. They do not require additional bottom tabs. Build this structure directly into working previews, evaluate navigation and task completion, and adjust only if user evidence identifies an issue.

## 6. Release and implementation sequence

Use a direct-build workflow with Claude Code. No separate wireframe phase or standalone Figma screens. The product direction above is approved; begin with a read-only repository assessment and implementation proposal. After the designer approves the first coding milestone, build in the existing design system, show a working preview, review UX and edge cases, test, and refine before progressing. A preview does not authorize a production release.

| Milestone | Work | Exit gate |
|---|---|---|
| 0 — Read-only assessment | Inspect repo; identify existing reusable components, data coverage, migrations, target methodology safety and remaining design details; propose lean implementation sequence | Written verified inventory, dependencies and approved first coding milestone |
| 1 — Foundations | Nutrient fields/unknown semantics; goal/target settings; stable categories; migration/versioning; navigation shell where safe | Unit and migration tests; V1 data preserved; working preview |
| 2 — Today and nutrient navigation | Combined Today view; date/category actions; core nutrient hierarchy; all-nutrients and direct details; prepare daily contributor integration | Working preview reviewed against usability tasks; accessibility and functional tests |
| 3 — Onboarding and personalization | Goal selection, conditional paths, verified targets, preferences and settings | Working preview; no unsafe/unverified estimates |
| 4 — Logging and My Menu | Search, categories, required batch creation and amount review, save from diary, reuse and one-time customization, partial data, custom food, archive/edit | Working preview; end-to-end tests; no duplicate or history regression |
| 5 — Nutrition awareness and progress | Required goal-aware insight capability, daily nutrient contributors, date filtering and coverage; period-level contributor analysis only if feasible | Working preview; known contributions reconcile, validated rules, existing trend safeguards |
| 6 — Regression and release | Run full suite; verify device/offline, storage, backup, UI and accessibility; validate with users; review final preview | User approval and regression pass before release |

Planning target: 7–10 working days for a lean iteration, not a guaranteed deadline. Dataset expansion, reviewed target methodology, safe historical corrections and migration may require additional time. Keep each implementation milestone small, reviewable and independently testable; do not merge before approval.

## 7. Acceptance and quality gates

- Core V1 behavior still works: repeated foods, last portion, duplicate safeguard, Undo persistence, meal order, search fallback, offline startup and storage restore.
- Verify tests for all new business rules and migration paths. Run existing unit/browser coverage, including Chromium, Firefox and WebKit; verify phone emulation and relevant performance/accessibility budgets. Preserve the existing test standards; do not remove tests to get a passing build.
- Retain established service-worker/offline behavior; test first-time offline search after required assets are available, existing installation updates, interrupted writes and repeated actions.
- Verify accessibility: semantic controls, focus, contrast, native labels, 44 pt targets and screen-reader feedback. Actual phone VoiceOver/TalkBack testing remains a user-side release check if not completed.
- Usability validation on working previews before merging/releasing changed flows: test selecting goals, setting targets, finding vitamins/minerals, navigating Today and logging food, recognizing meal/recipe/custom food, batch-creating and saving/reusing meals (including directly from the diary), using one-time meal changes, interpreting an insight and finding food contributors, deleting an item and customizing categories. Aim for at least 5/6 unassisted on complex tasks and 6/6 on fundamental navigation/control; these are proposed targets, not measured outcomes. Fix observed problems; do not require a separate wireframe round.
- Do not report a result, real user testing outcome or technical behavior as verified unless actually tested.

### Differentiation validation

Run a focused comparative usability study on the finished working V2 preview rather than adding another design phase. The designer owns the benchmark study; the development assistant only needs to enable the specified tasks with accessible, measurable flows and stable test fixtures. Compare equivalent scenarios with V1 and familiar nutrition-tracking workflows where available, using the same foods/amounts, comparable account/access conditions, and alternating order where practical. Keep personal health data out of test scenarios. Document sample, limitations and any unequal functionality or access conditions.

| Task | Evidence to capture |
|---|---|
| Record a familiar multi-item meal, then reuse it on another date | Completion, time, taps, errors; verify the selected date, category and portion. |
| Save an already logged combination and reuse it with a one-time change | Completion and re-entry effort; confirm original saved meal and historical log stay unchanged. |
| Configure compatible goals and understand the priority emphasis | Unassisted completion and ability to explain why the nutrient is highlighted. |
| Find a vitamin or mineral and understand logged contributors | Time to find details; participant accurately identifies top known contributors and recognizes incomplete data. |
| Interpret a brief goal-aware insight | Participant explains the insight in their own words and finds its supporting detail without assistance. |
| Overall preference | Ask which experience users would choose for daily nutrition awareness and why; collect satisfaction and reasons, including any limitations. |

Proposed success criteria: maintain the unassisted completion targets above, aim for a faster or equally efficient repeat-logging experience and better comprehension/discoverability on the key nutrition-awareness tasks, and record actual preference rather than assuming it. These are hypotheses and test targets, not achieved outcomes. If a task underperforms, diagnose and fix the relevant workflow; do not respond by adding unrelated features. No comparative superiority claim without measured supporting evidence.

## 8. Remaining design details and technical gates — resolve before relevant implementation

The high-level UX decisions in Section 3 are approved; do not repeat the option-selection process.

1. Exact goal labels, compatibility mapping and custom-goal priority mapping.
2. Exact supported nutrition targets, authoritative reference sources, calculation methods, eligibility and safeguards.
3. Final data-audited nutrient list, optional fat placement on compact food cards and responsive information hierarchy.
4. Implementation details for navigation, search states, expandable groups, empty/error states, and data coverage messaging; review through working previews.
5. Stable category IDs and historical label snapshots, including restore behavior and migrations.
6. Missing-ingredient partial recipe UX and serving conversion rules; archived referenced item behavior.
7. Feasible scope of explicit bulk historical correction and versioned target history. If not safely achievable, move those enhancements to V2.x.
8. Insight prioritization and target-type-specific thresholds; no fake nutritional or health scoring. Audit daily contributor attribution/aggregation from stored snapshots, especially compound entries, partial values and V1 migration. Report limitations and propose a safe, lean implementation before coding.
9. PWA backup-reminder feasibility and persistence limits; retain manual export/restore regardless.

## 9. Explicitly out of scope for V2.0

- Full meal planner, automated meal generation, predictive intake simulation and curated recipe discovery.
- Barcode, voice, photo/AI recognition, external recipe import and other unvalidated logging methods.
- Exercise, sleep, fasting, body measurements, dedicated weight diary and adaptive metabolic coaching.
- Specialized nutrient compounds/individual amino acids, health scores and complex nutrient ratios.
- Mandatory accounts, cloud sync, social sharing, paid APIs, subscription-based functionality.
- Replacing tokens, changing approved typography/spacing, rebuilding unaffected V1 areas.

These are candidates for later V2.x updates only if evidence and technical feasibility justify them. No separate V3 is planned.

## 10. Instruction for development assistant

First respond with a concise read-only assessment: current implementation versus this plan, reusable components, dependencies, data/migration risks, unresolved technical gates, and a lean milestone proposal. The product differentiation priorities in Section 1 and UX decisions in Section 3 are already approved. Treat nutrition awareness and efficient reuse as primary outcomes, not optional enhancements; scope the implementation around the required daily contributor, insight, batch-creation and save-from-diary capabilities. Do not ask the designer to repeat those decisions or create separate wireframes. Do not modify code until the designer approves the first coding milestone.

Use the existing repository, stack, tokens, approved design system and V1 safeguards. Implement only the selected milestone on a V2 branch; provide a functional preview with screenshots or a preview link, explain material UX decisions and edge cases, report exact changes, tests and remaining issues. Wait for the designer's review before merging or moving to the next milestone. Resolve clinical calculation and data-coverage gates before exposing recommendations or new nutrient fields. Do not add unapproved features, redesign unrelated screens, or present assumptions as verified facts.
