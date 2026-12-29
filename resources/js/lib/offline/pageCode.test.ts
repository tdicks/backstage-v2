import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchEveryPageCode, PAGE_CODE_DELAY_MS } from './pageCode';

describe('fetchEveryPageCode', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('fetches every page’s code once the app has started, and tries a missing one again when the signal’s back', async () => {
        const fetched: string[] = [];
        let isOnline = false;
        const router = {
            routesById: { home: 'home', songbook: 'songbook' },
            loadRouteChunk: (route: never) => {
                if (route === 'songbook' && !isOnline) {
                    return Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
                }
                fetched.push(route);

                return Promise.resolve();
            },
        };
        const stop = fetchEveryPageCode(router);

        await vi.advanceTimersByTimeAsync(PAGE_CODE_DELAY_MS - 1);
        expect(fetched).toEqual([]);

        await vi.advanceTimersByTimeAsync(1);
        expect(fetched).toEqual(['home']);

        isOnline = true;
        window.dispatchEvent(new Event('online'));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetched).toEqual(['home', 'songbook']);

        window.dispatchEvent(new Event('online'));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetched).toEqual(['home', 'songbook']);
        stop();
    });
});
