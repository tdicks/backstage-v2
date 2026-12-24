import { useSyncExternalStore } from 'react';

/**
 * For a control at the right of a page's top row (the + on Sets and a jam's page, Edit on a set):
 * on phones it moves left by the Live badge's width while the badge shows, so the badge never covers
 * it (agreed 2026-12-24). The layout sets --live-badge-room to the badge's width plus a gap, or 0.
 */
export const roomForLiveBadge = 'mr-(--live-badge-room) md:mr-0';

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
