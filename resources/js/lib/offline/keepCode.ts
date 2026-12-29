/**
 * Starts the service worker for everyone, not only those with phone notifications on, so the
 * app's code is kept on the phone (agreed 2026-12-29, see `public/sw.js`). Not while developing,
 * where the code changes under the same names.
 */
export function keepAppCode(nav: Navigator = navigator, isBuilt = import.meta.env.PROD): void {
    if (!isBuilt || !('serviceWorker' in nav)) {
        return;
    }

    nav.serviceWorker.register('/sw.js').catch(() => undefined);
}
