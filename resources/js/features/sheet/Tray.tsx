import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Where the tray's point sits: under the tapped note, or failing that the song's ⌄. */
function pointFor(tray: HTMLElement): number | null {
    const row = tray.closest('li');
    const target = row?.querySelector<HTMLElement>('[data-note][aria-expanded="true"]') ?? null;

    if (target === null) {
        return null;
    }

    const trayBox = tray.getBoundingClientRect();
    const targetBox = target.getBoundingClientRect();
    const middle = targetBox.left + targetBox.width / 2 - trayBox.left;

    return Math.min(Math.max(middle, 16), trayBox.width - 16);
}

/**
 * The choices that open under a note you tapped (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/5kEekwFc3BrMBLpZ4R691S): a tinted tray with a point aiming at the note,
 * the question in bold at the top. A decision puts the button pair in it (`TrayPair`); a list puts rows.
 * It never looks like a note, so its choices can't pass for parts.
 */
export function Tray({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const [point, setPoint] = useState<number | null>(null);

    useLayoutEffect(() => {
        const tray = ref.current;

        if (tray === null) {
            return;
        }

        const place = () => setPoint(pointFor(tray));
        place();
        window.addEventListener('resize', place);

        return () => window.removeEventListener('resize', place);
    }, []);

    return (
        <div ref={ref} role="group" aria-label={label} className={cn('line-open relative mt-3 rounded-lg bg-page px-4 pt-3 pb-1 text-ink', className)}>
            {point !== null ? (
                <span aria-hidden="true" className="absolute -top-1.5 size-3.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-page" style={{ left: point }} />
            ) : null}
            <p className="relative text-body font-bold">{label}</p>
            {children}
        </div>
    );
}

/** A decision's two answers at the right: the plain word first, then the one filled button. */
export function TrayPair({ children }: { children: ReactNode }) {
    return <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 py-2">{children}</div>;
}
