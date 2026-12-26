import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Movement on the display (agreed 2026-12-26): only when something changes, never on a loop.
 * The old lifts away, then the new rises in; rows that go collapse so the rest slide up.
 * With reduced motion, everything simply swaps.
 */
export const LEAVE_MS = 350;
export const ENTER_MS = 500;

function prefersReducedMotion(): boolean {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Shows its children; when `id` changes, the old content lifts away before the new rises in. */
export function Swap({ id, children }: { id: string; children: ReactNode }) {
    const lastId = useRef(id);
    const lastChildren = useRef(children);
    const [leaving, setLeaving] = useState<ReactNode | null>(null);
    const [isEntering, setIsEntering] = useState(false);

    useLayoutEffect(() => {
        if (lastId.current !== id && !prefersReducedMotion()) {
            setLeaving(lastChildren.current);
        }

        lastId.current = id;
        lastChildren.current = children;
    }, [id, children]);

    useEffect(() => {
        if (leaving === null) {
            return;
        }

        const timer = window.setTimeout(() => {
            setLeaving(null);
            setIsEntering(true);
        }, LEAVE_MS);

        return () => window.clearTimeout(timer);
    }, [leaving]);

    useEffect(() => {
        if (!isEntering) {
            return;
        }

        const timer = window.setTimeout(() => setIsEntering(false), ENTER_MS);

        return () => window.clearTimeout(timer);
    }, [isEntering]);

    if (leaving !== null) {
        return (
            <div className="display-out" aria-hidden="true">
                {leaving}
            </div>
        );
    }

    return (
        <div key={id} className={isEntering ? 'display-in' : undefined}>
            {children}
        </div>
    );
}

export type Moving<T> = { key: string; item: T; motion: 'still' | 'in' | 'out' };

/**
 * A list where rows that go stay a moment to collapse in place, and new rows rise in.
 * Nothing moves on the first showing.
 */
export function useMovingRows<T>(items: T[], keyOf: (item: T) => string): Moving<T>[] {
    const previous = useRef<{ key: string; item: T }[] | null>(null);
    const [leavers, setLeavers] = useState<{ key: string; item: T; index: number }[]>([]);
    const [entering, setEntering] = useState<string[]>([]);
    const keys = items.map(keyOf).join('\n');

    useLayoutEffect(() => {
        const now = items.map((item) => ({ key: keyOf(item), item }));
        const before = previous.current;
        previous.current = now;

        if (before === null || prefersReducedMotion()) {
            return;
        }

        const nowKeys = new Set(now.map((row) => row.key));
        const beforeKeys = new Set(before.map((row) => row.key));
        const gone = before.flatMap((row, index) => (nowKeys.has(row.key) ? [] : [{ ...row, index }]));
        const fresh = now.filter((row) => !beforeKeys.has(row.key)).map((row) => row.key);

        if (gone.length > 0) {
            setLeavers((current) => [...current.filter((row) => !nowKeys.has(row.key)), ...gone]);
            window.setTimeout(() => setLeavers((current) => current.filter((row) => !gone.some((left) => left.key === row.key))), ENTER_MS);
        }

        if (fresh.length > 0) {
            setEntering((current) => [...current, ...fresh]);
            window.setTimeout(() => setEntering((current) => current.filter((key) => !fresh.includes(key))), ENTER_MS);
        }
        // Only the keys say whether rows came or went.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys]);

    const rows: Moving<T>[] = items.map((item) => {
        const key = keyOf(item);

        return { key, item, motion: entering.includes(key) ? 'in' : 'still' };
    });

    for (const leaver of [...leavers].sort((a, b) => a.index - b.index)) {
        if (rows.some((row) => row.key === leaver.key)) {
            continue;
        }

        rows.splice(Math.min(leaver.index, rows.length), 0, { key: leaver.key, item: leaver.item, motion: 'out' });
    }

    return rows;
}

/** The laptop's own time, checked every few seconds so the clock never lags a minute. */
export function useNow(): Date {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 5_000);

        return () => window.clearInterval(timer);
    }, []);

    return now;
}

/** As on a wall clock: 22:41. */
export function clockTime(date: Date): string {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export type Bar = { kind: 'soon'; time: string; minutes: number } | { kind: 'closed' };

/** Minutes before last orders when the strip shows (agreed 2026-12-26). */
export const LAST_ORDERS_WARNING_MINUTES = 15;

/** The strip along the bottom: counting down to last orders from 15 minutes before, then "Bar closed". */
export function barAt(lastOrders: { time: string; at: string } | null, now: Date): Bar | null {
    if (lastOrders === null) {
        return null;
    }

    const msLeft = new Date(lastOrders.at).getTime() - now.getTime();

    if (msLeft <= 0) {
        return { kind: 'closed' };
    }

    const minutes = Math.ceil(msLeft / 60_000);

    return minutes <= LAST_ORDERS_WARNING_MINUTES ? { kind: 'soon', time: lastOrders.time, minutes } : null;
}
