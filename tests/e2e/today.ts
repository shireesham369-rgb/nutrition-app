// Shared steps for the Today screen. Meal cards start closed, so a test opens them to reach the foods.
import { expect, type Page } from '@playwright/test';

/** Opens every meal card that has food in it. */
export async function openMeals(page: Page) {
  const meals = page.getByRole('region', { name: 'Meals', exact: true });
  await expect(meals).toBeVisible();
  const closed = meals.getByRole('button', { expanded: false });
  while (await closed.count()) await closed.first().click();
}
