import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
