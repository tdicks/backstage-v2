import type { ReactNode } from 'react';

/**
 * A heading on the desk above a card or list ("Next jam", "Coming up"). Always a 44px row,
 * with or without a link on the right, and 8px more above it than the gap between cards, so the
 * first heading on Home and on Jams sits in exactly the same place under the page title (agreed
 * 2026-12-21).
 */
export function DeskHeading({
    id,
    children,
    action,
    level = 2,
}: {
    id?: string;
    children: ReactNode;
    action?: ReactNode;
    /** 3 inside a page's section. */ level?: 2 | 3;
}) {
    const Heading = level === 3 ? 'h3' : 'h2';

    return (
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
            <Heading id={id} className="text-body font-bold text-desk-muted">
                {children}
            </Heading>
            {action}
        </div>
    );
}
