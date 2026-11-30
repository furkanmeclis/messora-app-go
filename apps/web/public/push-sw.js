/* Messora web push (Phase 18 P6). Push only: this worker is registered
 * with the scope /push/, which no page lives under, so it never controls a
 * page and caches nothing (the installable app was removed in Phase 17).
 * It shows the notifications the API sends (apps/backend/internal/modules/notify) and
 * opens their link on click. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
    event.waitUntil(self.clients.claim()),
);

self.addEventListener('push', (event) => {
    let msg = {};
    try {
        msg = event.data ? event.data.json() : {};
    } catch {
        msg = { title: 'Messora', body: event.data ? event.data.text() : '' };
    }
    const title = msg.title || 'Messora';
    event.waitUntil(
        self.registration.showNotification(title, {
            body: msg.body || '',
            tag: msg.tag || undefined,
            renotify: Boolean(msg.tag),
            icon: '/bff/favicon',
            badge: '/bff/favicon',
            data: { url: msg.url || '/notifications' },
        }),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL(
        event.notification.data?.url || '/notifications',
        self.location.origin,
    );
    event.waitUntil(
        (async () => {
            const pages = await self.clients.matchAll({
                type: 'window',
                includeUncontrolled: true,
            });
            for (const page of pages) {
                if (
                    new URL(page.url).origin === target.origin &&
                    'focus' in page
                ) {
                    await page.focus();
                    return page.navigate(target.href);
                }
            }
            return self.clients.openWindow(target.href);
        })(),
    );
});
