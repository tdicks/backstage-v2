import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether a page's top row has a + at the far right, so the pinned Live circle sits just left of it
 * (agreed 2026-12-24, mock-up https://claude.ai/artifact/S1FXotYb9v6G7ce177W96g).
 */
let pluses = 0;
const listeners = new Set<() => void>();

function changed(by: number) {
    pluses += by;
    listeners.forEach((listener) => listener());
}

/** For a + in a page's top row: while it's shown, the Live circle moves left to make room. */
export function useRoomForLiveCircle(isShown = true): void {
    useEffect(() => {
        if (!isShown) {
            return;
        }

        changed(1);

        return () => changed(-1);
    }, [isShown]);
}

export function useIsBesideAPlus(): boolean {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);

            return () => listeners.delete(listener);
        },
        () => pluses > 0,
    );
}

/**
 * Whether the jam's Now strip is on screen: the Live circle (and pill) step aside while it is, and
 * come back once it scrolls away (agreed 2026-12-24, mock-up https://claude.ai/artifact/Mw2pqyM8JWYkU4vVf277zF).
 */
let stripsShowing = 0;
const stripListeners = new Set<() => void>();

export function setStripShowing(isShowing: boolean): () => void {
    if (!isShowing) {
        return () => {};
    }

    stripsShowing += 1;
    stripListeners.forEach((listener) => listener());

    return () => {
        stripsShowing -= 1;
        stripListeners.forEach((listener) => listener());
    };
}

export function useIsNowStripShowing(): boolean {
    return useSyncExternalStore(
        (listener) => {
            stripListeners.add(listener);

            return () => stripListeners.delete(listener);
        },
        () => stripsShowing > 0,
    );
}
