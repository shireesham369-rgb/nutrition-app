// Shared helpers for the official USDA source files listed in data/sources.json.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const dataDir = resolve(import.meta.dirname, '..');
export const rawDir = join(dataDir, 'raw');
export const sourcesPath = join(dataDir, 'sources.json');

export interface SourceFile {
  id: 'sr_legacy' | 'fndds' | 'fped' | 'foundation';
  dataset: string;
  release: string;
  url: string;
  file: string;
  sha256: string | null;
}

export function readSources(): { note: string; files: SourceFile[] } {
  return JSON.parse(readFileSync(sourcesPath, 'utf8'));
}

export function sha256(buf: Uint8Array): string {
  return createHash('sha256').update(buf).digest('hex');
}

/** Reads a downloaded source file and checks it against its recorded checksum. */
export function readVerified(src: SourceFile): Buffer {
  const buf = readFileSync(join(rawDir, src.file));
  const actual = sha256(buf);
  if (!src.sha256) throw new Error(`${src.file}: no recorded checksum. Run npm run data:download -- --record first.`);
  if (actual !== src.sha256) {
    throw new Error(`${src.file}: checksum mismatch. Expected ${src.sha256}, got ${actual}.`);
  }
  return buf;
}

/**
 * The source files the build actually reads. Foundation Foods is read only when reviewed pairings exist
 * (data/curated/foundation-pairings.csv has rows), so it is not downloaded or checked until then.
 */
export function requiredSources(all = false): SourceFile[] {
  const pairings = join(dataDir, 'curated', 'foundation-pairings.csv');
  const hasPairings = existsSync(pairings) && readFileSync(pairings, 'utf8').trim().split('\n').length > 1;
  return readSources().files.filter((f) => all || f.id !== 'foundation' || hasPairings);
}
