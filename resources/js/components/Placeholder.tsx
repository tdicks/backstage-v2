import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { useIsOnline } from '@/lib/offline/connection';
import { CANT_REACH_WORDS, TroubleNote } from './PageTrouble';

/** How long loading has to take before placeholders show, so a fast load doesn't flicker. */
export const PLACEHOLDER_DELAY_MS = 150;

type PlaceholderProps = {
    /** What's loading, for screen readers: "Finding people for drums". */
    label: string;
    rows: number;
    /** person: a pick (circle and a line); line: a line of text; card: a paper card on the desk. */
    shape: 'person' | 'line' | 'card';
    className?: string;
};

const widths = ['62%', '45%', '70%', '52%', '58%'];

/**
 * Faint pencil-grey rows where loading data will appear (agreed 2026-12-22, mock-up
 * https://claude.ai/artifact/Cf7ujVFACQtB9pcWVjqPVs). They take up about the final size at once
 * but only show after PLACEHOLDER_DELAY_MS, and pulse gently (still under Reduce Motion). Pair it
 * with `useFadeInAfterLoading` so the real content fades in over them. With no signal, a page's
 * cards say "Can't reach Backstage" instead, since nothing will load until the signal's back
 * (agreed 2026-12-29); the page then loads by itself.
 */
export function Placeholder({ label, rows, shape, className }: PlaceholderProps) {
    const [isShowing, setIsShowing] = useState(false);
    const isOnline = useIsOnline();

    useEffect(() => {
        const timer = setTimeout(() => setIsShowing(true), PLACEHOLDER_DELAY_MS);

        return () => clearTimeout(timer);
    }, []);

    const bar = (index: number, extra?: string) => (
        <span className={cn('block h-2.5 rounded-[3px] bg-muted/20', extra)} style={{ width: widths[index % widths.length] }} />
    );

    if (!isOnline && shape === 'card') {
        return (
            <div className={className}>
                <TroubleNote title="Can’t reach Backstage" words={CANT_REACH_WORDS} />
            </div>
        );
    }

    return (
        <div role="status" aria-busy="true" aria-label={label} className={cn(isShowing ? 'placeholder-pulse' : 'invisible', className)}>
            {shape === 'person' ? (
                <ul className="flex flex-col gap-1" aria-hidden="true">
                    {Array.from({ length: rows }, (_, index) => (
                        <li key={index} className="flex min-h-12 items-center gap-2.5 rounded-[3px] border border-line/60 px-2.5">
                            <span className="size-6 flex-none rounded-full bg-muted/20" />
                            {bar(index)}
                        </li>
                    ))}
                </ul>
            ) : null}
            {shape === 'line' ? (
                <div className="flex flex-col gap-3 py-1.5" aria-hidden="true">
                    {Array.from({ length: rows }, (_, index) => bar(index))}
                </div>
            ) : null}
            {shape === 'card' ? (
                <ul className="flex flex-col gap-2" aria-hidden="true">
                    {Array.from({ length: rows }, (_, index) => (
                        <li key={index} className="paper flex flex-col gap-2.5 rounded-[4px] px-4 py-4">
                            {bar(index, 'h-3.5')}
                            {bar(index + 2)}
                            {bar(index + 1, 'w-1/3')}
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}

/** "fade-in" for content that appears after waiting on a load, so it fades in over the placeholders. */
export function useFadeInAfterLoading(isLoading: boolean): string | undefined {
    const hasWaited = useRef(isLoading);

    if (isLoading) {
        hasWaited.current = true;
    }

    return !isLoading && hasWaited.current ? 'fade-in' : undefined;
}
