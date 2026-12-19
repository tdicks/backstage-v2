/*
 * Backstage's service worker: shows phone notifications and opens the right page when one is
 * tapped. It caches nothing; the app always loads from the server.
 */
self.addEventListener('push', (event) => {
    const notice = event.data ? event.data.json() : {};

    event.waitUntil(
        self.registration.showNotification(notice.title || 'Backstage', {
            body: notice.body,
            icon: notice.icon,
            badge: notice.badge,
            tag: notice.tag,
            data: notice.data,
        }),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            const open = windows.find((client) => client.url.startsWith(self.location.origin));

            if (open) {
                return open.focus().then((client) => (client && 'navigate' in client ? client.navigate(url) : undefined));
            }

            return self.clients.openWindow(url);
        }),
    );
});
