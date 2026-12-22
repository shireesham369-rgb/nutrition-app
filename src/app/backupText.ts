// How a backup's size and contents are worded (Profile and the update screen).
import type { Counts } from '../storage/index.ts';

export function megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? 'less than 1 MB' : `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: mb < 10 ? 1 : 0 }).format(mb)} MB`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function countsText(c: Counts): string {
  return [plural(c.entries, 'entry', 'entries'), plural(c.meals, 'saved meal'), plural(c.recipes, 'recipe'), plural(c.customFoods, 'custom food')].join(', ');
}
