import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleHomeScreenLayout } from './standalone';

function openedFromHomeScreen(matches: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query }));
}

describe('settleHomeScreenLayout', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('nudges the page once it loads from the Home Screen', () => {
        openedFromHomeScreen(true);
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((step) => {
            step(0);

            return 0;
        });
        const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

        settleHomeScreenLayout();
        window.dispatchEvent(new Event('load'));

        expect(scrollTo).toHaveBeenCalledTimes(2);
    });

    it('leaves the page alone in the browser', () => {
        openedFromHomeScreen(false);
        const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

        settleHomeScreenLayout();
        window.dispatchEvent(new Event('load'));

        expect(scrollTo).not.toHaveBeenCalled();
    });
});
