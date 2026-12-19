import { describe, expect, it } from 'vitest';
import { databaseNameFor, isPreviewBuild, previewNumber } from './dbName.ts';

describe('database name per build', () => {
  it('production keeps the production database', () => {
    expect(databaseNameFor('/nutrition-app/')).toBe('nutrition-app');
    expect(isPreviewBuild('/nutrition-app/')).toBe(false);
    expect(databaseNameFor('/')).toBe('nutrition-app');
  });

  it('each pull request preview gets its own database', () => {
    expect(databaseNameFor('/nutrition-app/pr-preview/pr-6/')).toBe('nutrition-app-preview-pr-6');
    expect(databaseNameFor('/nutrition-app/pr-preview/pr-12/')).toBe('nutrition-app-preview-pr-12');
    expect(previewNumber('/nutrition-app/pr-preview/pr-12')).toBe(12);
    expect(isPreviewBuild('/nutrition-app/pr-preview/pr-1/')).toBe(true);
  });

  it('a path that only looks similar is production', () => {
    expect(databaseNameFor('/nutrition-app/pr-preview/')).toBe('nutrition-app');
    expect(databaseNameFor('/nutrition-app/pr-preview/pr-x/')).toBe('nutrition-app');
  });
});
