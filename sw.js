const CACHE_PREFIX = 'bumoji-weather-shell-';
const CACHE_NAME = 'bumoji-weather-shell-v6-9f970c63';
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/index-C0Nos7jj.js",
  "./assets/index-DnzYoCrf.css",
  "./assets/web-BgHDeZio.js",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg",
  "./icons/maskable-512.png"
];

function isHtmlResponse(response) {
  const ct = response.headers.get('content-type') || '';
  return ct.toLowerCase().includes('text/html');
}

function isCacheableStaticResponse(request, response) {
  if (!response || !response.ok || response.type !== 'basic') return false;
  // Never store an HTML fallback page under a JS/CSS/image/manifest cache key
  if (request.mode !== 'navigate' && isHtmlResponse(response)) return false;
  return true;
}

self.addEventListener('install', (event) => {
  // Atomic install: if any required precache asset fails, abort and keep the old SW alive.
  // Do NOT call skipWaiting() here so running tabs never mix old HTML with new/deleted chunks.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  // Only delete old app-shell caches matching CACHE_PREFIX; never touch unrelated caches or localStorage.
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin API calls (Open-Meteo, AQ, geocoding) or sw.js itself
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // Navigation requests: network-first, falling back to precached index.html offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic' && isHtmlResponse(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((res) => res || Response.error())),
    );
    return;
  }

  // Hashed Vite assets under /assets/: immutable, cache-first
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (isCacheableStaticResponse(request, response)) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => Response.error());
      }),
    );
    return;
  }

  // Other same-origin static files (manifest, icons): cache-first with safe background revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (isCacheableStaticResponse(request, response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || networkFetch;
    }),
  );
});
