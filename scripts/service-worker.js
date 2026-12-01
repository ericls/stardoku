/**
 * Service worker for the web build: makes the game work offline (and installable).
 *
 * `scripts/prepare-web.ts` writes this to dist/sw.js, prefixed with
 * `self.STARDOKU_BUILD = { version, files }`: a content hash of the build, and every file in it.
 *
 * - Install: download the whole build into a cache named after its version, then take over at once.
 * - Pages: every navigation (/, /story/12, …) gets the cached app shell, so the game starts
 *   instantly and offline. A new release is fetched in the background and used on the next launch.
 * - Other requests: from the caches, else the network. The previous release's cache is kept, so a
 *   page still running the old bundle can load its old lazy chunks after an update takes over.
 */
const { version, files } = self.STARDOKU_BUILD;
const PREFIX = 'stardoku-';
const CACHE = PREFIX + version;
/** The app shell. `/`, not `/index.html`: Cloudflare Pages redirects that to `/`. */
const SHELL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `no-cache` revalidates anything the browser already has (usually a cheap 304: the page has
      // just loaded most of these), so this release can't be stitched from stale files.
      await cache.addAll(files.map((url) => new Request(url, { cache: 'no-cache' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Keep this release and the one before it (cache keys are in creation order).
      const ours = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      await Promise.all(ours.slice(0, -1).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => (await (await caches.open(CACHE)).match(SHELL)) ?? fetch(request))(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    })(),
  );
});
