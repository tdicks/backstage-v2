import type { ReactNode } from 'react';

/**
 * A heading on the desk above a card or list ("Next jam", "Coming up"). Always a 44px row,
 * with or without a link on the right, and 8px more above it than the gap between cards, so the
 * first heading on Home and on Jams sits in exactly the same place under the page title (agreed
 * 2026-12-21). A size for each level (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/Mez1L5oC45HH93rJcsrdKY): straight under the page's title it's a section
 * (22, light ink), bigger than the 18px card names under it; a group inside a section (`level` 3)
 * stays small and muted.
 */
export function DeskHeading({
    id,
    children,
    action,
    detail,
    level = 2,
}: {
    id?: string;
    children: ReactNode;
    action?: ReactNode;
    /** A plain line under the heading with something relevant about it (a date, a count), so the heading stays a name. Use sparingly. */
    detail?: ReactNode;
    /** 3 inside a page's section. */ level?: 2 | 3;
}) {
    const Heading = level === 3 ? 'h3' : 'h2';

    return (
        // A group inside a section (level 3) is a small label: its own height, close to what it labels (agreed 2026-12-28).
        <div className={level === 3 ? 'mb-2 flex items-center justify-between gap-3' : 'mt-2 flex min-h-11 items-center justify-between gap-3'}>
            <span className="flex flex-col">
                <Heading id={id} className={level === 3 ? 'text-body font-bold text-desk-muted' : 'text-section text-desk-ink'}>
                    {children}
                </Heading>
                {detail ? <span className="text-detail text-desk-muted">{detail}</span> : null}
            </span>
            {action}
        </div>
    );
}
