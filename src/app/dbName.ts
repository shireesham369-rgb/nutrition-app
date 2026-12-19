// Which on-device database this build uses. Production and pull request previews are served from the
// same GitHub Pages origin, so they would share IndexedDB. Each preview therefore gets its own
// database, named from its path, and can never read or change the production data.
import { DATABASE_NAME } from '../storage/index.ts';

const PREVIEW_PATH = /\/pr-preview\/pr-(\d+)\/?$/;

/** The preview number for a base path such as "/nutrition-app/pr-preview/pr-12/", or null for production. */
export function previewNumber(basePath: string): number | null {
  const m = PREVIEW_PATH.exec(basePath);
  return m ? Number(m[1]) : null;
}

/** "nutrition-app" in production; "nutrition-app-preview-pr-12" in the preview of pull request 12. */
export function databaseNameFor(basePath: string): string {
  const n = previewNumber(basePath);
  return n === null ? DATABASE_NAME : `${DATABASE_NAME}-preview-pr-${n}`;
}

/** True only in pull request preview builds: review tools such as sample data exist only there. */
export function isPreviewBuild(basePath: string): boolean {
  return previewNumber(basePath) !== null;
}
