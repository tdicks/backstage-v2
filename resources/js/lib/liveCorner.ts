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
