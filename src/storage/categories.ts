// Meal categories: add, rename, move, hide, archive, restore and delete. Each function returns the new list for
// `updateSettings({ categories })` and refuses a change that would leave the list unusable. Past entries
// keep the category's id and the name it had when they were logged, so none of these touches history.
import { StorageError } from './errors.ts';
import { CATEGORY_LIMIT, CATEGORY_NAME_MAX, type CategoryRecord, type CategoryStatus, type MealSlot } from './records.ts';

type List = readonly CategoryRecord[];

const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const refuse = (message: string): never => {
  throw new StorageError('InvalidRecord', message);
};

function checkedName(list: List, name: string, self?: MealSlot): string {
  const clean = name.trim();
  if (!clean) refuse('Enter a name for the category.');
  if (clean.length > CATEGORY_NAME_MAX) refuse(`Use at most ${CATEGORY_NAME_MAX} characters.`);
  // A deleted category's name can be used again.
  const clash = list.find((c) => c.id !== self && c.status !== 'deleted' && same(c.name, clean));
  if (clash) refuse(clash.status === 'archived' ? `“${clash.name}” is archived. Restore it, or use another name.` : `You already have “${clash.name}”.`);
  return clean;
}

function find(list: List, id: MealSlot): CategoryRecord {
  return list.find((c) => c.id === id && c.status !== 'deleted') ?? refuse('This category no longer exists.');
}

/** The categories offered for logging, in order. */
export function activeCategories(list: List): CategoryRecord[] {
  return list.filter((c) => c.status === 'active');
}

export function addCategory(list: List, name: string, newId: () => string = () => crypto.randomUUID()): CategoryRecord[] {
  if (list.filter((c) => c.status !== 'deleted').length >= CATEGORY_LIMIT) refuse(`You can have at most ${CATEGORY_LIMIT} categories.`);
  return [...list, { id: `cat-${newId()}`, name: checkedName(list, name), time: null, status: 'active' }];
}

export function renameCategory(list: List, id: MealSlot, name: string): CategoryRecord[] {
  find(list, id);
  const clean = checkedName(list, name, id);
  return list.map((c) => (c.id === id ? { ...c, name: clean } : c));
}

/** Moves a category to a position in the list (0 = first). */
export function moveCategory(list: List, id: MealSlot, to: number): CategoryRecord[] {
  const moving = find(list, id);
  if (!Number.isInteger(to) || to < 0 || to >= list.length) refuse('That position is not in the list.');
  const rest = list.filter((c) => c.id !== id);
  return [...rest.slice(0, to), moving, ...rest.slice(to)];
}

/** Hides, archives, deletes or brings back a category. The last active one stays, so there is always one to log to. */
export function setCategoryStatus(list: List, id: MealSlot, status: CategoryStatus): CategoryRecord[] {
  const current = find(list, id);
  if (status !== 'active' && current.status === 'active' && activeCategories(list).length === 1) refuse('Keep at least one category active.');
  return list.map((c) => (c.id === id ? { ...c, status } : c));
}
