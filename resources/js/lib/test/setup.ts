import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
    cleanup();
});

/** jsdom has <dialog> but not its modal methods. */
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        if (this.open) {
            this.open = false;
            this.dispatchEvent(new Event('close'));
        }
    };
}

/**
 * Tests are on a phone: screen-width queries (the laptop layout's `useIsLaptop`) don't match, while
 * other queries answer as before. A test can still stub `matchMedia` to try a laptop.
 */
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const answer = window.matchMedia.bind(window);
    window.matchMedia = (query: string): MediaQueryList => {
        if (!/\bwidth\b/.test(query)) {
            return answer(query);
        }

        const quiet = (): void => undefined;

        return {
            matches: false,
            media: query,
            onchange: null,
            addEventListener: quiet,
            removeEventListener: quiet,
            addListener: quiet,
            removeListener: quiet,
            dispatchEvent: () => false,
        };
    };
}
