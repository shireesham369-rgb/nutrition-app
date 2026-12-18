// Downloads the official USDA files into data/raw/ (not committed) and verifies
// them against the checksums in data/sources.json. Use --record only when a
// source file is deliberately added or changed; it writes the new checksums.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rawDir, readSources, sha256, sourcesPath } from './sources.ts';

const record = process.argv.includes('--record');
const sources = readSources();
mkdirSync(rawDir, { recursive: true });

for (const src of sources.files) {
  const path = join(rawDir, src.file);
  if (!existsSync(path)) {
    process.stdout.write(`Downloading ${src.url}\n`);
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`${src.url}: HTTP ${res.status}`);
    writeFileSync(path, new Uint8Array(await res.arrayBuffer()));
  }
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
