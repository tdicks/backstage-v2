/*
 * Backstage's service worker: keeps the app's code on the phone, and shows phone notifications
 * and opens the right page when one is tapped.
 *
 * The app's code (/build/assets/) is kept once fetched (agreed 2026-12-29), so a weak signal only
 * slows the first visit after a new version. Those files are named by their contents and never
 * change, so a kept copy is never out of date. Pages and the API always come from the server.
 */
const CODE_CACHE = 'app-code';
const MOST_FILES_KEPT = 300;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/build/assets/')) {
        return;
    }

    event.respondWith(
        caches.open(CODE_CACHE).then(async (cache) => {
            const kept = await cache.match(event.request);

            if (kept) {
                return kept;
            }

            const response = await fetch(event.request);

            if (response.ok) {
                event.waitUntil(cache.put(event.request, response.clone()).then(() => forgetOldest(cache)));
            }

            return response;
        }),
    );
});

/** Old versions' files go once there are more than enough for a few versions. */
async function forgetOldest(cache) {
    const files = await cache.keys();

    await Promise.all(files.slice(0, Math.max(0, files.length - MOST_FILES_KEPT)).map((file) => cache.delete(file)));
}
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
