// Reads custom properties from token CSS text and resolves var() chains to final values.
// Used by tests (with the CSS files read from disk) to check values, contrast and naming.

export function parseCustomProperties(css: string): Map<string, string> {
  const out = new Map<string, string>();
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // Only top-level :root blocks (the media-query override in sizes.css is for motion only).
  for (const block of noComments.matchAll(/(?:^|\n):root\s*\{([^}]*)\}/g)) {
    for (const decl of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(decl[1], decl[2].trim());
  }
  return out;
}

/** Follows var(--x) references until a value without var() is reached. */
export function resolveVar(props: ReadonlyMap<string, string>, name: string, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`Circular token: ${[...seen, name].join(' → ')}`);
  const value = props.get(name);
  if (value === undefined) throw new Error(`Unknown token ${name}`);
  const only = value.match(/^var\((--[\w-]+)\)$/);
  if (only) return resolveVar(props, only[1], [...seen, name]);
  return value.replace(/var\((--[\w-]+)\)/g, (_, inner: string) => resolveVar(props, inner, [...seen, name]));
}
