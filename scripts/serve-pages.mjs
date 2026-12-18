// A small static server that behaves like GitHub Pages for end-to-end tests:
// production at /nutrition-app/, a simulated pull request preview at
// /nutrition-app/pr-preview/pr-1/, and the production 404.html (status 404)
// for every missing path, just as Pages serves the site-root 404.html.
// Tests only: the storage test harness (dist-harness/, never deployed) at
// /nutrition-app/__storage-harness__/, on the same origin as the app.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const port = Number(process.env.PORT ?? 4173);
const root = resolve(import.meta.dirname, '..');
const mounts = [
  ['/nutrition-app/__storage-harness__/', join(root, 'dist-harness')],
  ['/nutrition-app/pr-preview/pr-1/', join(root, 'dist-pr-sim')],
  ['/nutrition-app/', join(root, 'dist')],
];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function fileFor(pathname) {
  for (const [prefix, dir] of mounts) {
    if (!pathname.startsWith(prefix)) continue;
    const rel = normalize(decodeURIComponent(pathname.slice(prefix.length)));
    if (rel.startsWith('..')) return null;
    let file = join(dir, rel);
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      await stat(file);
      return file;
    } catch {
      return null;
    }
  }
  return null;
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  // Like Pages, a folder address without its trailing slash redirects to it.
  if (!pathname.endsWith('/') && (await fileFor(`${pathname}/`))) {
    res.writeHead(301, { Location: `${pathname}/` }).end();
    return;
  }
  const file = await fileFor(pathname);
  if (file) {
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
    return;
  }
  res.writeHead(404, { 'Content-Type': types['.html'] });
  res.end(await readFile(join(root, 'dist', '404.html')));
}).listen(port, () => console.log(`Pages simulator on http://localhost:${port}/nutrition-app/`));
