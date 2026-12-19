import { describe, expect, it, vi } from 'vitest';
import { reloadForNewVersion } from './newVersion';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
    const items = new Map<string, string>();

    return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
}

describe('reloadForNewVersion', () => {
    it('reloads when the code for a screen is gone after a deploy', () => {
        const reload = vi.fn();

        expect(reloadForNewVersion(memoryStorage(), reload, 100_000)).toBe(true);
        expect(reload).toHaveBeenCalledOnce();
    });

    it('does not reload again straight away, so a missing file cannot loop', () => {
        const storage = memoryStorage();
        const reload = vi.fn();

        reloadForNewVersion(storage, reload, 100_000);

        expect(reloadForNewVersion(storage, reload, 103_000)).toBe(false);
        expect(reloadForNewVersion(storage, reload, 120_000)).toBe(true);
        expect(reload).toHaveBeenCalledTimes(2);
    });
});
