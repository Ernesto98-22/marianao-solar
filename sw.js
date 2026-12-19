/* Service Worker de Marianao Solar Energy.
   - Cachea la app shell y las imágenes.
   - No intercepta admin, autenticación ni la API de Supabase.
   - Sube VERSION cuando cambies CSS/JS/imágenes de la app. */
const VERSION = 'ms-2026-12-18-2';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/fallback-data.js',
  './js/catalog.js',
  './manifest.json',
  './assets/icons.svg',
  './favicon.svg',
  './img/icons/icon-192.png',
  './img/icons/icon-512.png',
  './img/icons/apple-touch-icon.png',
  './img/placeholders/default.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // El panel de administración siempre va a la red: no queremos versiones viejas.
  if (
    url.pathname.includes('admin.html') ||
    url.pathname.includes('/js/admin.js') ||
    url.pathname.includes('/css/admin.css') ||
    url.pathname.includes('/vendor/')
  ) return;

  // La API de Supabase (productos, reseñas, auth) no se cachea aquí.
  if (url.origin !== self.location.origin && !request.destination.includes('image')) return;
  if (url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/') || url.pathname.includes('/storage/v1/object/sign')) return;

  // Páginas HTML: red primero; si falla, lo último guardado.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return (await caches.match('./index.html')) || Response.error();
        })
    );
    return;
  }

  // Imágenes (locales o Supabase Storage): caché primero. Se van guardando al usarse.
  if (request.destination === 'image') {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || Response.error());
      })
    );
    return;
  }

  // CSS, JS y otros recursos propios: caché primero.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        }).catch(() => Response.error());
      })
    );
  }
});
