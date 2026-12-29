import { useLocation } from '@tanstack/react-router';
import { Placeholder } from '@/components/Placeholder';
import { placeNames } from '@/components/PageTrouble';

/** How long a page's data may take before the new page shows with placeholders: as `waitBriefly`. */
export const PAGE_PENDING_MS = 300;

/**
 * The new page while its data is on the way (agreed 2026-12-29, mock-up
 * https://claude.ai/artifact/TqCT7ca3aLhtPZdEZoj88R), so a tap is answered at once instead of the
 * old page sitting there. A place's own page (Jams, Sets, Songbook, You) keeps its heading; a page
 * inside one shows only placeholders, as its heading isn't known yet. With no signal the
 * placeholders say "Can't reach Backstage".
 */
export function PagePending() {
    const { pathname } = useLocation();
    const segments = pathname.split('/').filter(Boolean);
    const heading = segments.length === 1 ? placeNames[segments[0] ?? ''] : undefined;

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4">
            {heading ? <h1 className="text-title text-desk-ink">{heading}</h1> : null}
            <Placeholder label="Opening this page" rows={3} shape="card" />
        </div>
    );
}
