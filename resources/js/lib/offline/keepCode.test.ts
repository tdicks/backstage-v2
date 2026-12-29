import { describe, expect, it, vi } from 'vitest';
import { keepAppCode } from './keepCode';

function navigatorWith(register: () => Promise<unknown>): Navigator {
    return { serviceWorker: { register } } as unknown as Navigator;
}

describe('keepAppCode', () => {
    it('starts the service worker that keeps the app’s code (agreed 2026-12-29)', () => {
        const register = vi.fn(() => Promise.resolve());
        keepAppCode(navigatorWith(register), true);

        expect(register).toHaveBeenCalledWith('/sw.js');
    });

    it('doesn’t while developing', () => {
        const register = vi.fn(() => Promise.resolve());
        keepAppCode(navigatorWith(register), false);

        expect(register).not.toHaveBeenCalled();
    });

    it('does nothing where the browser has no service workers', () => {
        expect(() => keepAppCode({} as Navigator, true)).not.toThrow();
    });
});
