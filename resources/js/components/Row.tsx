import { ArrowUpRightIcon, ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * One row on every list (agreed 2026-12-23, mock-up https://claude.ai/artifact/R6TosC7rE5TZfxAUi6FUN8):
 * a bold line, 4px, a grey line, and one sign at the right saying what a tap does. Rows share one
 * card with a line between them. The whole row is the tap: put `rowTap` on its button or link.
 */
export const rowList = 'divide-y divide-rule';

/** The tap target of a row: at least 48px, 10px above and below the words. */
export const rowTap = 'flex min-h-12 w-full items-center gap-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-ink';

/** The words of a row. `isCut` keeps a summary of a long value (a description, a song order) to one line. */
export function RowWords({ title, detail, isCut = false, after }: { title: ReactNode; detail?: ReactNode; isCut?: boolean; after?: ReactNode }) {
    return (
        <span className="min-w-0 flex-1">
            {after ? (
                <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 text-body font-semibold">{title}</span>
                    {after}
                </span>
            ) : (
                <span className="block text-body font-semibold">{title}</span>
            )}
            {detail ? <span className={cn('mt-1 block text-detail text-muted', isCut && 'truncate')}>{detail}</span> : null}
        </span>
    );
}

/** ⌄ opens here (turned up while open), › goes to another page, ↗ leaves the app. */
export function RowSign({ kind, isOpen = false }: { kind: 'open' | 'page' | 'away'; isOpen?: boolean }) {
    const className = 'size-5 flex-none text-muted';

    if (kind === 'open') {
        return <ChevronDownIcon aria-hidden="true" className={cn(className, 'transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} />;
    }

    return kind === 'page' ? <ChevronRightIcon aria-hidden="true" className={className} /> : <ArrowUpRightIcon aria-hidden="true" className={className} />;
}
