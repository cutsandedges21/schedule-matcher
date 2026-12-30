// public/sw.js
//
// Push only. There is deliberately no fetch handler and no cache: this worker
// must never be the reason a student sees yesterday's version of the app.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Still show something: iOS revokes push from a site that stays silent.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Schedule Matcher', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      data: { link: data.link },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data && event.notification.data.link;
  const url = new URL(typeof link === 'string' ? link : '/notifications', self.location.origin);
  // In-app only, whatever the payload says.
  const target = url.origin === self.location.origin ? url.href : `${self.location.origin}/notifications`;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          await client.focus();
          await client.navigate(target);
          return;
        } catch {
          // Not controllable by this worker; try the next, or open a new one.
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
