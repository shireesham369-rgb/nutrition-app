// Demo days for the Today layouts. The food values are USDA's, per 100 g, copied from public/data/foods.json;
// totals come from the app's own nutrition engine, so missing values behave as they will in the app.
import { nutritionFromValues, scaleNutrition, storedValues, sumNutrition, markNutritionEstimated, type Nutrition } from '../../nutrition/index.ts';

type Values = readonly (number | null)[];

// In NUTRIENTS order (src/nutrition/foodRecord.ts).
const FOODS = {
  oats: ['Oats, dry', [379, 13.15, 67.7, 6.52, 10.1, 0.99, null, 6, 1.11, 0, 0, 0, 0, 0.42, 2, 0.46, 0.155, 1.125, 0.1, 32, 0, 52, 4.25, 138, 410, 362, 3.64, 0.391, 28.9]],
  yogurt: ['Greek yogurt, plain, lowfat', [73, 9.95, 3.94, 1.92, 0, 3.56, null, 34, 1.23, 0, 90, 0.8, 0, 0.04, 0.2, 0.044, 0.233, 0.197, 0.055, 12, 0.52, 115, 0.04, 11, 137, 141, 0.6, 0.021, 12.4]],
  chicken: ['Chicken breast, roasted', [165, 31.02, 0, 3.57, 0, 0, null, 74, 1.01, 0.03, 6, 0, 0.1, 0.27, 0.3, 0.07, 0.114, 13.712, 0.6, 4, 0.34, 15, 1.04, 29, 228, 256, 1, 0.049, 27.6]],
  rice: ['Brown rice, cooked', [123, 2.74, 25.58, 0.97, 1.6, 0.24, null, 4, 0.26, 0, 0, 0, 0, 0.17, 0.2, 0.178, 0.069, 2.561, 0.123, 9, 0, 3, 0.56, 39, 103, 86, 0.71, 0.106, 5.8]],
  salad: ['Lettuce salad with vegetables, no dressing', [24, 1.07, 4.58, 0.2, 1.5, 1.9, 0, 39, 0.035, 0, 239, 9.6, 0, 0.44, 88.1, 0.054, 0.068, 0.446, 0.089, 39, 0, 32, 0.31, 19, 27, 272, 0.24, 0.047, 0.3]],
  salmon: ['Salmon, baked or broiled', [274, 25.4, 0.01, 18.4, 0, 0.01, 0, 294, 4.279, 1.992, 75, 2.9, 13.7, 4.11, 4.3, 0.185, 0.168, 10.559, 0.733, 23, 3.87, 11, 0.44, 34, 305, 452, 0.46, 0.062, 32.1]],
  banana: ['Banana, raw', [97, 0.74, 22.71, 0.28, 1.7, 15.8, 0, 0, 0.112, 0, 1, 12, 0, 0.1, 0.1, 0.054, 0, 0.653, 0.212, 15, 0, 5, 0, 28, 22, 326, 0.16, 0.101, 0]],
  milk: ['Milk, whole', [61, 3.27, 4.63, 3.2, 0, 4.81, 0, 38, 1.86, 0.001, 32, 0, 1.1, 0.05, 0.3, 0.056, 0.138, 0.105, 0.061, 0, 0.54, 123, 0, 12, 101, 150, 0.42, 0.001, 1.9]],
  // Made up: two custom foods whose labels leave out some values, and all vitamins and minerals.
  soup: ['Takeaway soup', storedValues({ protein: 9, sodium: 800 })],
  bar: ['Homemade granola bar', storedValues({ energy: 450, protein: 10, carbs: 60, fat: 18, sugar: 24 })],
} as const satisfies Record<string, readonly [string, Values]>;

export interface DemoEntry {
  name: string;
  amount: string;
  estimated: boolean;
  nutrition: Nutrition;
}

export interface DemoMeal {
  id: string;
  name: string;
  entries: readonly DemoEntry[];
  /** What Repeat offers while the meal is empty, e.g. "Repeat Friday's dinner". */
  repeat?: string;
}

export interface DemoDay {
  dateLabel: string;
  title: string;
  isToday: boolean;
  meals: readonly DemoMeal[];
}

function entry(food: keyof typeof FOODS, grams: number, amount: string, estimated = false): DemoEntry {
  const [name, values] = FOODS[food];
  const nutrition = scaleNutrition(nutritionFromValues(values), grams / 100);
  return { name, amount, estimated, nutrition: estimated ? markNutritionEstimated(nutrition) : nutrition };
}

export function totalOf(entries: readonly DemoEntry[]): Nutrition | null {
  return entries.length ? sumNutrition(entries.map((e) => e.nutrition)) : null;
}

const breakfast = [entry('oats', 54, '2 × 0.33 cup (54 g)'), entry('yogurt', 200, '1 container (200 g)')];
const lunch = [entry('chicken', 150, '150 g'), entry('rice', 202, '1 cup (202 g)'), entry('salad', 120, '120 g', true)];

export const DAYS = {
  populated: {
    dateLabel: 'Wed, 23 December',
    title: 'Today',
    isToday: true,
    meals: [
      { id: 'breakfast', name: 'Breakfast', entries: breakfast },
      { id: 'lunch', name: 'Lunch', entries: lunch },
      { id: 'dinner', name: 'Dinner', entries: [], repeat: "Repeat yesterday's dinner" },
      { id: 'snacks', name: 'Snacks', entries: [entry('bar', 40, '1 bar (40 g)')] },
    ],
  },
  empty: {
    dateLabel: 'Wed, 23 December',
    title: 'Today',
    isToday: true,
    meals: [
      { id: 'breakfast', name: 'Breakfast', entries: [], repeat: "Repeat yesterday's breakfast" },
      { id: 'lunch', name: 'Lunch', entries: [], repeat: "Repeat yesterday's lunch" },
      { id: 'dinner', name: 'Dinner', entries: [], repeat: "Repeat yesterday's dinner" },
      { id: 'snacks', name: 'Snacks', entries: [] },
    ],
  },
  // Only foods with values missing: some totals are partly known, and fiber is entirely unknown.
  partial: {
    dateLabel: 'Wed, 23 December',
    title: 'Today',
    isToday: true,
    meals: [
      { id: 'breakfast', name: 'Breakfast', entries: [entry('bar', 40, '1 bar (40 g)')] },
      { id: 'lunch', name: 'Lunch', entries: [entry('soup', 100, '1 serving'), entry('bar', 40, '1 bar (40 g)')] },
      { id: 'dinner', name: 'Dinner', entries: [], repeat: "Repeat yesterday's dinner" },
      { id: 'snacks', name: 'Snacks', entries: [] },
    ],
  },
  // Meals the person renamed, reordered and added themselves.
  custom: {
    dateLabel: 'Wed, 23 December',
    title: 'Today',
    isToday: true,
    meals: [
      { id: 'breakfast', name: 'Morning', entries: breakfast },
      { id: 'pre-workout', name: 'Pre-workout', entries: [entry('banana', 126, '1 banana (126 g)'), entry('milk', 244, '1 cup (244 g)')] },
      { id: 'lunch', name: 'Lunch', entries: lunch },
      { id: 'late', name: 'Late evening after the night shift', entries: [], repeat: "Repeat yesterday's late evening meal" },
      { id: 'dinner', name: 'Family dinner', entries: [] },
    ],
  },
  // A past day with a category the person made themselves.
  past: {
    dateLabel: 'Sat, 19 December',
    title: 'Saturday',
    isToday: false,
    meals: [
      { id: 'breakfast', name: 'Breakfast', entries: breakfast },
      { id: 'pre-workout', name: 'Pre-workout', entries: [entry('banana', 126, '1 banana (126 g)'), entry('milk', 244, '1 cup (244 g)')] },
      { id: 'lunch', name: 'Lunch', entries: lunch },
      { id: 'dinner', name: 'Dinner', entries: [entry('salmon', 140, '1 small fillet (140 g)'), entry('rice', 202, '1 cup (202 g)')] },
      { id: 'snacks', name: 'Snacks', entries: [], repeat: "Repeat Friday's snacks" },
    ],
  },
} as const satisfies Record<string, DemoDay>;
