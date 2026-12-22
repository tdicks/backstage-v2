import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Keeps what you tapped where it was on screen when `opened` changes. Opening a line lower down
 * closes the one above it, and without this everything below moves up by that line's height, so
 * the part you tapped slides up the screen (reported 2026-12-22).
 */
export function useKeepTappedInPlace(opened: unknown): void {
    const tapped = useRef<{ element: Element; top: number } | null>(null);

    // Capturing on the document runs before React's own click handling changes anything.
    useEffect(() => {
        const remember = (event: MouseEvent) => {
            if (event.target instanceof Element) {
                const remembered = { element: event.target, top: event.target.getBoundingClientRect().top };
                tapped.current = remembered;
                // Forget a tap that didn't open or close anything, so a later change doesn't use it.
                requestAnimationFrame(() => {
                    if (tapped.current === remembered) {
                        tapped.current = null;
                    }
                });
            }
        };

        document.addEventListener('click', remember, true);

        return () => document.removeEventListener('click', remember, true);
    }, []);

    useLayoutEffect(() => {
        const was = tapped.current;
        tapped.current = null;

        if (was === null || !was.element.isConnected) {
            return;
        }

        const moved = was.element.getBoundingClientRect().top - was.top;

        if (Math.abs(moved) > 1) {
            window.scrollBy({ top: moved, left: 0, behavior: 'instant' });
        }
    }, [opened]);
}
