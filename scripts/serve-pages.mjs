// A small static server that behaves like GitHub Pages for end-to-end tests:
// production at /nutrition-app/, a simulated pull request preview at
// /nutrition-app/pr-preview/pr-1/, and the production 404.html (status 404)
// for every missing path, just as Pages serves the site-root 404.html.
// Tests only: a simulated deploy at /nutrition-app/pr-preview/pr-2/ (see below).
// Tests only: connections from a browser context with the __test_offline cookie are dropped (see below).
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
  ['/nutrition-app/pr-preview/pr-2/', join(root, 'dist-update-a')],
  ['/nutrition-app/', join(root, 'dist')],
];
// Tests only: a simulated deploy for the update tests. /nutrition-app/pr-preview/pr-2/ serves build A
// (dist-update-a), or build B (dist-update-b, which differs only by BUILD_VARIANT=b) after
// GET /__test__/deploy?build=b. The switch is kept per browser (by its User-Agent), so the update test can
// run in several engines at the same time without one engine's deploy reaching another's. (A cookie was
// tried first, but WebKit's service worker did not send it when installing the new version.)
const updateMount = mounts[2][0];
const deployedB = new Set();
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

async function fileFor(pathname, buildB) {
  for (const [prefix, mounted] of mounts) {
    const dir = buildB && prefix === updateMount ? join(root, 'dist-update-b') : mounted;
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
  // Tests only: a browser context holding this cookie is offline as far as this server is concerned:
  // its connections are dropped, as when the network is down (see goOffline in tests/e2e/offline.spec.ts).
  if (/(?:^|;\s*)__test_offline=1(?:;|$)/.test(req.headers.cookie ?? '')) {
    req.socket.destroy();
    return;
  }
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
  if (pathname === '/__test__/blank') {
    res.writeHead(200, { 'Content-Type': types['.html'] }).end('<!doctype html><title>blank</title>');
    return;
  }
  const agent = req.headers['user-agent'] ?? '';
  if (pathname === '/__test__/deploy') {
    if (searchParams.get('build') === 'b') deployedB.add(agent);
    else deployedB.delete(agent);
    res.writeHead(204).end();
    return;
  }
  const buildB = deployedB.has(agent);
  // Like Pages, a folder address without its trailing slash redirects to it.
  if (!pathname.endsWith('/') && (await fileFor(`${pathname}/`, buildB))) {
    res.writeHead(301, { Location: `${pathname}/` }).end();
    return;
  }
  const file = await fileFor(pathname, buildB);
  if (file) {
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
    return;
  }
  res.writeHead(404, { 'Content-Type': types['.html'] });
  res.end(await readFile(join(root, 'dist', '404.html')));
}).listen(port, () => console.log(`Pages simulator on http://localhost:${port}/nutrition-app/`));
