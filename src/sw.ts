/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

declare let self: ServiceWorkerGlobalScope;

// Activate new service worker versions immediately
self.skipWaiting();
clientsClaim();

// Precache static build assets injected by vite-plugin-pwa
const precacheEntries = self.__WB_MANIFEST || [];
precacheAndRoute(precacheEntries);
cleanupOutdatedCaches();

// SPA offline navigation fallback (only when index.html is precached in production build)
const hasIndexHtml = precacheEntries.some((entry) => {
  const url = typeof entry === 'string' ? entry : entry.url;
  return url === 'index.html' || url === '/index.html';
});
if (hasIndexHtml) {
  const appShellHandler = createHandlerBoundToURL('/index.html');
  registerRoute(
    new NavigationRoute(appShellHandler, {
      denylist: [
        /^\/api\//,
        /^\/assets\//,
        /^\/\.well-known\//,
        /^\/sw\.js$/,
        /^\/manifest\.webmanifest$/,
        /^\/robots\.txt$/,
        /^\/sitemap\.xml$/,
        /^\/llms\.txt$/,
        /^\/llms-full\.txt$/,
        /^\/site-index\.json$/,
        /^\/humans\.txt$/,
        /^\/browserconfig\.xml$/,
        /^\/og-image\.jpg$/,
        /^\/google[a-z0-9]+\.html$/,
      ],
    })
  );
}

// Fonts (Google Fonts & Fontshare) — CacheFirst for fast repeat loads & offline styling
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com' ||
    url.origin === 'https://api.fontshare.com' ||
    url.origin === 'https://cdn.fontshare.com',
  new CacheFirst({
    cacheName: 'yaadse-fonts-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 24,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  })
);

// Same-origin images/icons — StaleWhileRevalidate
registerRoute(
  ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
  new StaleWhileRevalidate({
    cacheName: 'yaadse-images-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
    ],
  })
);

// Safe read-only dashboard API GET endpoints — NetworkFirst with offline cache fallback
const CACHEABLE_API_PATHS = [
  '/api/status',
  '/api/elder',
  '/api/medicines',
  '/api/calls',
  '/api/health-issues',
  '/api/family',
  '/api/sarvam/agent-voice',
];

registerRoute(
  ({ request, sameOrigin, url }) =>
    sameOrigin &&
    request.method === 'GET' &&
    CACHEABLE_API_PATHS.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`)),
  new NetworkFirst({
    cacheName: 'yaadse-api-read-cache',
    networkTimeoutSeconds: 4,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
    ],
  })
);

// Preserved YaadSe Web Push Notification handler (VAPID)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'YaadSe alert',
    body: 'Please check in on your parent.',
    url: '/dashboard',
    tag: 'yaadse-alert',
    kind: 'problem',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'yaadse-alert',
    renotify: true,
    requireInteraction: payload.kind === 'urgent',
    data: {
      url: payload.url || '/dashboard',
      kind: payload.kind || 'problem',
    },
  } as NotificationOptions;

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/dashboard';
  const targetUrl =
    typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
