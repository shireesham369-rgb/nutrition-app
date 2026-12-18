// Downloads the official USDA files into data/raw/ (not committed) and verifies
// them against the checksums in data/sources.json. Use --record only when a
// source file is deliberately added or changed; it writes the new checksums.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rawDir, readSources, requiredSources, sha256, sourcesPath } from './sources.ts';

const record = process.argv.includes('--record');

// A zip starts with "PK\x03\x04"; the FPED .xls is an OLE2 compound file.
const SIGNATURES = [[0x50, 0x4b, 0x03, 0x04], [0xd0, 0xcf, 0x11, 0xe0]];
const looksLikeDataFile = (b: Uint8Array) => SIGNATURES.some((sig) => sig.every((x, i) => b[i] === x));

/**
 * Downloads one file. A response that is not a data file (such as an error or rate-limit page), or that
 * does not match the recorded checksum, is retried up to three times; it is never saved.
 */
async function download(url: string, expected: string | null): Promise<Uint8Array> {
  let problem = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (attempt > 1) await new Promise((r) => setTimeout(r, 5000 * (attempt - 1)));
    process.stdout.write(`Downloading ${url}${attempt > 1 ? ` (attempt ${attempt})` : ''}\n`);
    // A retry bypasses any stale cached copy: FoodData Central's CDN has served an older file at the same URL.
    const res = await fetch(attempt === 1 ? url : `${url}?nocache=${Date.now()}`);
    const body = new Uint8Array(await res.arrayBuffer());
    const type = res.headers.get('content-type') ?? 'unknown type';
    if (!res.ok) problem = `HTTP ${res.status}, ${type}`;
    else if (!looksLikeDataFile(body)) problem = `not a data file (${type}, ${body.length} bytes)`;
    else if (expected && sha256(body) !== expected) problem = `checksum ${sha256(body)} (${body.length} bytes), expected ${expected}`;
    else return body;
    process.stdout.write(`  ${problem}\n`);
  }
  throw new Error(`${url}: ${problem}`);
}
const sources = readSources();
mkdirSync(rawDir, { recursive: true });

// --all also fetches files the build does not read yet (Foundation Foods without pairings).
const wanted = new Set(requiredSources(process.argv.includes('--all') || record).map((f) => f.id));
for (const src of sources.files.filter((f) => wanted.has(f.id))) {
  const path = join(rawDir, src.file);
  if (!existsSync(path)) writeFileSync(path, await download(src.url, src.sha256));
  const actual = sha256(readFileSync(path));
  if (src.sha256 === null || record) {
    if (!record) throw new Error(`${src.file}: no recorded checksum. Re-run with --record to record it.`);
    src.sha256 = actual;
    process.stdout.write(`Recorded ${src.file} ${actual}\n`);
  } else if (src.sha256 !== actual) {
    throw new Error(`${src.file}: checksum mismatch. Expected ${src.sha256}, got ${actual}. Delete it and download again.`);
  } else {
    process.stdout.write(`Verified ${src.file}\n`);
  }
}
if (record) writeFileSync(sourcesPath, JSON.stringify(sources, null, 2) + '\n');
