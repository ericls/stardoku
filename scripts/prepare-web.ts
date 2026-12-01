/**
 * Readies `expo export -p web` output for Cloudflare Pages, and makes it an offline web app.
 *
 * 1. Expo serves package assets (expo-router's back arrow, for one) from paths like
 *    `/assets/node_modules/.pnpm/…/node_modules/expo-router/…`, but Pages never uploads a folder
 *    named `node_modules`. This renames those folders to `modules` and rewrites the URIs that
 *    point into them, then checks that every asset the bundles refer to exists.
 * 2. Adds the web app manifest, icons and theme color to index.html.
 * 3. Writes sw.js (from scripts/service-worker.js) with this build's version and file list, so
 *    the service worker can download the whole game for offline play.
 *
 * Usage: tsx scripts/prepare-web.ts [dist]
 */
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const RENAMED = 'modules';
const TEXT = /\.(js|html|css|json|map)$/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** `assets/node_modules/a/node_modules/b.png` → `assets/modules/a/modules/b.png` */
const rename = (url: string) => url.replace(/(^|\/)node_modules(?=\/)/g, `$1${RENAMED}`);

/** Renames every `node_modules` folder under `dir`, deepest first. */
function renameFolders(dir: string) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (!statSync(path).isDirectory()) continue;
    renameFolders(path);
    if (name === 'node_modules') renameSync(path, join(dir, RENAMED));
  }
}

if (!existsSync(join(dist, 'index.html'))) {
  throw new Error(`${dist}/index.html not found: run \`expo export -p web\` first`);
}

const toUrl = (path: string) => '/' + relative(dist, path).split(sep).join('/');
const moved = walk(dist)
  .map(toUrl)
  .filter((url) => url.includes('/node_modules/'));

renameFolders(dist);

const textFiles = walk(dist).filter((path) => TEXT.test(path));
let rewritten = 0;
for (const path of textFiles) {
  const before = readFileSync(path, 'utf8');
  let after = before;
  for (const url of moved) after = after.split(url).join(rename(url));
  if (after !== before) {
    writeFileSync(path, after);
    rewritten++;
  }
}

// Nothing may still point into a `node_modules` folder, and every asset URI must resolve.
const missing = new Set<string>();
for (const path of textFiles) {
  const text = readFileSync(path, 'utf8');
  if (text.includes('/assets/node_modules/')) missing.add(`${toUrl(path)} still refers to /assets/node_modules/`);
  // Only URIs that open a string: the embedded app config also mentions "./assets/icon.png".
  for (const [, url] of text.matchAll(/["'`](\/assets\/[^"'`\s)]+\.[a-z0-9]+)/gi)) {
    if (!existsSync(join(dist, decodeURI(url)))) missing.add(`${toUrl(path)} refers to missing ${url}`);
  }
}
if (missing.size > 0) {
  console.error([...missing].join('\n'));
  process.exit(1);
}

// Installable web app: manifest, home screen icons, and the theme color for the browser chrome.
const HEAD = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<meta name="description" content="A star-placing logic puzzle: one star in every row, column and color region." />',
  '<meta name="theme-color" content="#F6F4EF" media="(prefers-color-scheme: light)" />',
  '<meta name="theme-color" content="#14130F" media="(prefers-color-scheme: dark)" />',
  '<link rel="apple-touch-icon" href="/icons/icon-180.png" />',
  '<meta name="apple-mobile-web-app-title" content="Stardoku" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
];
const indexPath = join(dist, 'index.html');
const index = readFileSync(indexPath, 'utf8');
if (!index.includes('</head>')) throw new Error('index.html has no </head>');
writeFileSync(indexPath, index.replace('</head>', `${HEAD.map((tag) => `  ${tag}\n`).join('')}</head>`));

// The service worker downloads every file of the build (index.html as `/`, the URL it's served at).
const SKIP = new Set(['/_headers', '/metadata.json', '/sw.js']);
const files = walk(dist)
  .map((path) => ({ path, url: toUrl(path) }))
  .filter(({ url }) => !SKIP.has(url))
  .map(({ path, url }) => ({ url: url === '/index.html' ? '/' : url, hash: sha256(readFileSync(path)) }))
  .sort((a, b) => a.url.localeCompare(b.url));
const version = sha256(files.map((f) => `${f.url} ${f.hash}`).join('\n')).slice(0, 16);
const build = JSON.stringify({ version, files: files.map((f) => f.url) });
const worker = readFileSync(join(__dirname, 'service-worker.js'), 'utf8');
writeFileSync(join(dist, 'sw.js'), `self.STARDOKU_BUILD = ${build};\n${worker}`);

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

console.log(`prepare-web: moved ${moved.length} assets out of node_modules folders, rewrote ${rewritten} files`);
console.log(`prepare-web: sw.js caches ${files.length} files for offline play (version ${version})`);
