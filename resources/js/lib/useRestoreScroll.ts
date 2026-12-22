import { useElementScrollRestoration } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

/**
 * Coming back to a list (‹ Songbook), puts the page back where it was once the list is showing.
 * The router restores the scroll as soon as the address changes, which can be before the list has
 * rendered and so too short to scroll that far; this applies the router's saved position again.
 */
export function useRestoreScroll(isShowing: boolean): void {
    const saved = useElementScrollRestoration({ getElement: () => window });
    const hasRestored = useRef(false);

    useEffect(() => {
        if (!isShowing || hasRestored.current) {
            return;
        }

        hasRestored.current = true;

        if (saved !== undefined && Math.abs(window.scrollY - saved.scrollY) > 1) {
            window.scrollTo({ top: saved.scrollY, left: saved.scrollX });
        }
    }, [isShowing, saved]);
}
