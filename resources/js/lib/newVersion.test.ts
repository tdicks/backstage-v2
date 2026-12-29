import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILD_HEADER, cameBack, isTyping, noteLiveBuild, onMissingCode, reloadForNewVersion, setRunningBuild, useNewVersion } from './newVersion';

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

describe('onMissingCode', () => {
    it('reloads for the new build with signal, and never with none (agreed 2026-12-29)', () => {
        const reload = vi.fn();
        const offline = { preventDefault: vi.fn() };

        onMissingCode(offline, false, memoryStorage(), reload);
        expect(reload).not.toHaveBeenCalled();
        expect(offline.preventDefault).not.toHaveBeenCalled();

        const online = { preventDefault: vi.fn() };
        onMissingCode(online, true, memoryStorage(), reload);
        expect(reload).toHaveBeenCalledOnce();
        expect(online.preventDefault).toHaveBeenCalledOnce();
    });
});

describe('a newer build going live', () => {
    afterEach(() => {
        setRunningBuild(null);
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
    });

    it('offers Reload once a response says a different build is live', () => {
        setRunningBuild('abc123');
        const { result } = renderHook(() => useNewVersion());

        act(() => noteLiveBuild('abc123'));
        expect(result.current).toBe(false);

        act(() => noteLiveBuild('def456'));
        expect(result.current).toBe(true);
    });

    it('never counts the dev server', () => {
        setRunningBuild('dev');
        const { result } = renderHook(() => useNewVersion());

        act(() => noteLiveBuild('def456'));
        expect(result.current).toBe(false);
    });

    it('asks which build is live on coming back, and only offers Reload while you are typing', async () => {
        setRunningBuild('abc123');
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { headers: { [BUILD_HEADER]: 'def456' } })),
        );
        const input = document.createElement('input');
        input.value = 'Half a song tit';
        document.body.append(input);
        input.focus();
        const { result } = renderHook(() => useNewVersion());

        expect(isTyping()).toBe(true);
        cameBack();

        await waitFor(() => expect(result.current).toBe(true));
        expect(fetch).toHaveBeenCalledWith('/up', { method: 'HEAD', cache: 'no-store' });
    });

    it("doesn't count an empty field or a tick box as typing", () => {
        const input = document.createElement('input');
        document.body.append(input);
        input.focus();
        expect(isTyping()).toBe(false);

        input.type = 'checkbox';
        input.value = 'on';
        expect(isTyping()).toBe(false);
    });
});
