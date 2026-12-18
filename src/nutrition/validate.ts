// Input validation shared by the nutrition engine. Every public calculation validates what it is given
// and throws NutritionInputError instead of returning NaN, Infinity or a guessed value.

/** Thrown for any input the engine cannot calculate with. `field` names the input; nothing is guessed. */
export class NutritionInputError extends Error {
  readonly field: string;
  constructor(field: string, message: string) {
    super(`${field}: ${message}`);
    this.name = 'NutritionInputError';
    this.field = field;
  }
}

/**
 * Safety bounds that keep every result a finite, accurate number. They catch typing errors and
 * corrupt input; they are not nutrition rules, and screens may set tighter limits.
 */
export const LIMITS = {
  /** Largest quantity in one amount, in its unit (grams, servings, pieces...). */
  quantity: 100_000,
  /** Largest gram weight of one unit, serving or cooked recipe (100 kg). */
  grams: 100_000,
  /** Largest number of servings a recipe can make. */
  servings: 1_000,
  /** Largest nutrient value per serving of a custom food, or per 100 g. */
  nutrient: 1_000_000,
  /** Largest target value. */
  target: 1_000_000,
} as const;

/** Relative tolerance for comparisons of calculated values (floating-point noise, not a rounding rule). */
export const RELATIVE_TOLERANCE = 1e-9;

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A finite number above 0 and at most `max`. Fractions are allowed. */
export function requirePositive(field: string, value: unknown, max: number): number {
  if (!isNumber(value)) throw new NutritionInputError(field, 'must be a finite number');
  if (value <= 0) throw new NutritionInputError(field, 'must be greater than 0');
  if (value > max) throw new NutritionInputError(field, `must be at most ${max}`);
  return value;
}

/** A finite number of at least 0 and at most `max`. */
export function requireNonNegative(field: string, value: unknown, max: number): number {
  if (!isNumber(value)) throw new NutritionInputError(field, 'must be a finite number');
  if (value < 0) throw new NutritionInputError(field, 'must not be negative');
  if (value > max) throw new NutritionInputError(field, `must be at most ${max}`);
  return value;
}

/** A nutrient value: null (unknown) or a finite number of at least 0. Never coerces anything to 0. */
export function requireNutrientValue(field: string, value: unknown, max: number = LIMITS.nutrient): number | null {
  if (value === null) return null;
  return requireNonNegative(field, value, max);
}

/** Guards every calculated value: a result that is not finite is a bug, never shown. */
export function assertFinite(field: string, value: number): number {
  if (!Number.isFinite(value)) throw new NutritionInputError(field, 'calculation did not produce a finite number');
  return value;
}

/** a ≥ b, allowing floating-point noise. */
export function atLeast(a: number, b: number): boolean {
  return a >= b - RELATIVE_TOLERANCE * Math.max(1, Math.abs(b));
}

/** a > b by more than floating-point noise. */
export function greaterThan(a: number, b: number): boolean {
  return a > b + RELATIVE_TOLERANCE * Math.max(1, Math.abs(b));
}

export function requireText(field: string, value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new NutritionInputError(field, 'is required');
  return value;
}
