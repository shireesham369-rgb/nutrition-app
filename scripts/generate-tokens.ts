// Writes the token CSS files in src/tokens/ from the saved Figma snapshot.
// Run with `npm run tokens`. It never contacts Figma.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GENERATED_FILES, type FigmaSnapshot } from '../src/tokens/generate.ts';

const dir = join(import.meta.dirname, '..', 'src', 'tokens');
const snap = JSON.parse(readFileSync(join(dir, 'figma-variables.json'), 'utf8')) as FigmaSnapshot;
for (const [file, generate] of Object.entries(GENERATED_FILES)) {
  writeFileSync(join(dir, file), generate(snap));
  console.log(`wrote src/tokens/${file}`);
}
