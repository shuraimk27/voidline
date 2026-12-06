/* VOIDLINE — sw.js
 * One cache holding the whole game: after the first load it boots from disk
 * and plays with the network off. Bump VERSION to ship a new build.
 */
'use strict';

const VERSION = 'voidline-1.0.1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'favicon.svg',
  'css/game.css',
  'css/shell.css',
  'js/core.js',
  'js/audio.js',
  'js/engine.js',
  'js/input.js',
  'js/entities.js',
  'js/weapons.js',
  'js/enemies.js',
  'js/rooms.js',
  'js/upgrades.js',
  'js/meta.js',
  'js/ui.js',
  'js/game.js',
  'js/shell.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/screens/title.png',
  'icons/screens/combat.png',
  'icons/screens/phone.png'
];

const cacheName = VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(cacheName).then(async (cache) => {
      // addAll is all-or-nothing; add one by one so a single 404 cannot
      // leave the whole game uncached
      await Promise.all(
        SHELL.map((path) =>
          cache.add(new Request(new URL(path, self.registration.scope).href, { cache: 'reload' }))
            .catch(() => {})
        )
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('voidline-') && k !== cacheName).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = await caches.match(new URL('index.html', self.registration.scope).href);
        if (cached) return cached;
        try {
          return await fetch(req);
        } catch (err) {
          return new Response('<h1>VOIDLINE</h1><p>Offline and not cached yet — load it once with a connection.</p>', {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          });
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const hit = await caches.match(req, { ignoreSearch: false });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(cacheName).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      } catch (err) {
        const fallback = await caches.match(new URL('index.html', self.registration.scope).href);
        if (fallback) return fallback;
        throw err;
      }
    })()
  );
});
