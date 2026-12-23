import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A small underlined tool inside an open row or under a song (agreed 2026-12-23). One that opens a tray (`isExpanded` given) darkens while it's open, and the tray points at it. */
export function ToolWord({
    children,
    onClick,
    tone,
    isExpanded,
}: {
    children: ReactNode;
    onClick: () => void;
    tone?: 'you' | 'problem';
    isExpanded?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-expanded={isExpanded}
            data-tray-opener={isExpanded === undefined ? undefined : ''}
            className={cn(
                'inline-flex min-h-11 items-center text-detail font-medium underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink',
                tone === 'you' ? 'font-semibold text-you-ink' : tone === 'problem' ? 'text-problem' : 'text-muted',
                isExpanded && 'font-semibold text-ink decoration-ink',
            )}
        >
            {children}
        </button>
    );
}
