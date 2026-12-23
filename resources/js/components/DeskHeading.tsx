import type { ReactNode } from 'react';

/**
 * A heading on the desk above a card or list ("Your next jam", "Coming up"). Always a 44px row,
 * with or without a link on the right, and 8px more above it than the gap between cards, so the
 * first heading on Home and on Jams sits in exactly the same place under the page title (agreed
 * 2026-12-21).
 */
export function DeskHeading({ id, children, action }: { id?: string; children: ReactNode; action?: ReactNode }) {
    return (
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
            <h2 id={id} className="text-body font-bold text-desk-muted">
                {children}
            </h2>
            {action}
        </div>
    );
}
