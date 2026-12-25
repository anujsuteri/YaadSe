/* YaadSe Web Push Service Worker (Stage C) */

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
    tag: payload.tag || 'yaadse-alert',
    renotify: true,
    requireInteraction: payload.kind === 'urgent',
    data: {
      url: payload.url || '/dashboard',
      kind: payload.kind || 'problem',
    },
  };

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
