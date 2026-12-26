import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ParsedLocation } from '@tanstack/react-router';

const SettledContext = createContext<RefObject<boolean> | null>(null);

/**
 * Marks a page as settled once it has first shown. Notes, songs and sets that appear after that
 * ease in (see .arrive in app.css); the ones already there when the page opens just show.
 */
export function SettledAfterFirstShow({ children }: { children: ReactNode }) {
    const isSettled = useRef(false);

    useEffect(() => {
        isSettled.current = true;
    }, []);

    return <SettledContext.Provider value={isSettled}>{children}</SettledContext.Provider>;
}

/** "arrive" for something that appeared after its page settled, otherwise null. */
export function useArrive(): string | null {
    const isSettled = useContext(SettledContext);
    const [arrives] = useState(() => isSettled?.current === true);

    return arrives ? 'arrive' : null;
}

/** Wraps something that eases in when it appears after the page settled. */
export function Arrives({ children, className }: { children: ReactNode; className?: string }) {
    const arrive = useArrive();

    return <div className={[arrive, className].filter(Boolean).join(' ') || undefined}>{children}</div>;
}

const depth = (location: ParsedLocation): number => location.pathname.split('/').filter(Boolean).length;

/**
 * How the page changes (agreed 2026-12-21): going deeper (a jam from Jams) slides in from the right,
 * coming back slides the other way, and changing tab rises slightly as it fades. Search and filter changes don't move.
 */
export function pageTransitionTypes({
    fromLocation,
    toLocation,
    pathChanged,
}: {
    fromLocation?: ParsedLocation;
    toLocation: ParsedLocation;
    pathChanged: boolean;
}): string[] | false {
    if (!pathChanged || fromLocation === undefined) {
        return false;
    }

    const from = depth(fromLocation);
    const to = depth(toLocation);

    // Tabs (Home, Jams, Sets, Songbook, You) sit side by side.
    if (from <= 1 && to <= 1) {
        return ['across'];
    }

    if (to > from) {
        return ['deeper'];
    }

    if (to < from) {
        return ['back'];
    }

    return ['across'];
}

/**
 * For a page's loader: waits for its data for up to `ms` (agreed 2026-12-22, item 8), so a quick load
 * changes the page once with everything in place, and a slow one changes straight away to its
 * placeholders. Never fails: the page shows its own error.
 */
export function waitBriefly(load: Promise<unknown>, ms = 300): Promise<void> {
    return Promise.race([load.then(noop, noop), new Promise<void>((resolve) => setTimeout(resolve, ms))]);
}

function noop(): void {}

/**
 * Rows slide to their new places when a list's order changes (agreed 2026-12-24), so a swap is easy
 * to follow: each row is drawn where it was, then glides to where it is now. The row that moved
 * (`movedKey`) also glows briefly. Register each row with `rowRef(key)`; pass the order's keys.
 * Nothing moves for people who ask for reduced motion, or where the browser can't animate.
 */
/**
 * Draws the eye to words that just changed, like a set's estimated time once the server has worked
 * it out again (agreed 2026-12-26): they fade up from the amber of a change. Not on first showing,
 * and not for anyone who asked for less motion.
 */
export function useFlashOnChange<Element extends HTMLElement>(value: string) {
    const ref = useRef<Element>(null);
    const was = useRef(value);

    useLayoutEffect(() => {
        const element = ref.current;
        const hasChanged = was.current !== value;
        was.current = value;
        const isStill = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (!hasChanged || isStill || element === null || typeof element.animate !== 'function') {
            return;
        }

        const { color, opacity } = getComputedStyle(element);
        element.animate(
            [
                { color: 'var(--color-desk-action)', opacity: 0.35 },
                { color, opacity },
            ],
            { duration: 650, easing: 'ease-out' },
        );
    }, [value]);

    return ref;
}

export function useSlideIntoPlace<Key>(order: Key[], movedKey?: Key | null) {
    const rows = useRef(new Map<Key, HTMLElement>());
    const wasAt = useRef(new Map<Key, number>());
    const orderKey = order.join('|');
    const lastOrderKey = useRef(orderKey);

    // After every render the rows' places are noted, so they're fresh when the order next changes.
    useLayoutEffect(() => {
        const hasMoved = lastOrderKey.current !== orderKey;
        lastOrderKey.current = orderKey;
        const isStill = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const nowAt = new Map<Key, number>();

        rows.current.forEach((row, key) => {
            const top = row.getBoundingClientRect().top;
            nowAt.set(key, top);
            const before = wasAt.current.get(key);

            if (!hasMoved || isStill || before === undefined || before === top || typeof row.animate !== 'function') {
                return;
            }

            row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'translateY(0)' }], {
                duration: 220,
                easing: 'cubic-bezier(0.2, 0, 0, 1)',
            });

            if (key === movedKey) {
                row.animate([{ backgroundColor: 'var(--color-you-soft)' }, { backgroundColor: 'transparent' }], { duration: 700, easing: 'ease-out' });
            }
        });

        wasAt.current = nowAt;
    });

    return (key: Key) => (row: HTMLElement | null) => {
        if (row) {
            rows.current.set(key, row);
        } else {
            rows.current.delete(key);
        }
    };
}
