/**
 * Service Worker for Naadan Ruchikal Catering Order Management PWA.
 * Caches application shell assets only. Order data stays safely in IndexedDB
 * and is never touched or cleared during service worker updates.
 */

const CACHE_VERSION = 'v1.0.2';
const CACHE_NAME = `naadan-ruchikal-shell-${CACHE_VERSION}`;

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/database.js',
  './js/utils.js',
  './js/orders.js',
  './js/dashboard.js',
  './js/calendar.js',
  './js/kitchen.js',
  './js/backup.js',
  './js/settings.js',
  './assets/naadan-ruchikal-logo.webp',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('naadan-ruchikal-shell-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: serve cached index.html when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        return (
          cached ||
          fetch(request).catch(() =>
            new Response('Offline. Please open the installed Naadan Ruchikal app.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain' }
            })
          )
        );
      })
    );
    return;
  }

  // App shell assets: cache-first, fallback to network and cache if same-origin
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
