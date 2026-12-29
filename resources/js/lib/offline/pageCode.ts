/** Waits this long after the app starts, so the page you opened loads first. */
export const PAGE_CODE_DELAY_MS = 3_000;

type Router = {
    routesById: object;
    loadRouteChunk: (route: never) => Promise<void> | undefined;
};

/**
 * Fetches the code for every page quietly, one page at a time, once the app has started, so that
 * moving between pages never needs the network for code (agreed 2026-12-29). Without it, a page
 * opened for the first time with no signal can't load, and the browser shows its own blank error
 * page. A page whose code doesn't arrive is tried again when the signal comes back.
 */
export function fetchEveryPageCode(router: Router, win: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout'> = window): () => void {
    let isStopped = false;
    const missing = new Set(Object.values(router.routesById));

    const fetchMissing = async (): Promise<void> => {
        for (const route of [...missing]) {
            if (isStopped) {
                return;
            }

            try {
                await router.loadRouteChunk(route as never);
                missing.delete(route);
            } catch {
                // Still missing: tried again when the signal's back.
            }
        }
    };

    const onOnline = () => void fetchMissing();
    win.setTimeout(() => void fetchMissing(), PAGE_CODE_DELAY_MS);
    win.addEventListener('online', onOnline);

    return () => {
        isStopped = true;
        win.removeEventListener('online', onOnline);
    };
}
