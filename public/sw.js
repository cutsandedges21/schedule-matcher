// public/sw.js
//
// Push only. There is deliberately no fetch handler and no cache: this worker
// must never be the reason a student sees yesterday's version of the app.
//
// iPhones on iOS 18.4 or later show and open notifications without asking this
// file (see pushPayload in supabase/functions/deliver-notifications/message.ts).
// It does the same job everywhere else.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const text = (value) => (typeof value === 'string' ? value : '');

self.addEventListener('push', (event) => {
  // Whatever arrives, show something: iOS revokes push from a site that stays silent.
  let notice = {};
  try {
    notice = event.data.json().notification || {};
  } catch {
    notice = { body: event.data ? event.data.text() : '' };
  }
  const tag = text(notice.tag);
  event.waitUntil(
    self.registration.showNotification(text(notice.title) || 'Schedule Matcher', {
      body: text(notice.body),
      icon: '/icon-192.png',
      // Android keeps only the outline of this one, so it is not the coloured icon.
      badge: '/badge-96.png',
      // The same notice again replaces the old one, and buzzes: it says something new.
      tag,
      renotify: tag !== '',
      data: { open: text(notice.navigate) },
    })
  );
});

/** Only the page is taken from the address, so a tap can never leave the app. */
function pageOf(address) {
  try {
    const { pathname, search, hash } = new URL(address);
    if (!pathname.startsWith('//')) return pathname + search + hash;
  } catch {
    /* not an address */
  }
  return '/notifications';
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const page = pageOf(event.notification.data && event.notification.data.open);

  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (open) {
        // Already running: the app goes there itself (NotificationsProvider).
        open.postMessage({ open: page });
        return open.focus();
      }
      return self.clients.openWindow(page);
    })()
  );
});
