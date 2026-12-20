import type { ReactNode } from 'react';
import { FreeParts } from './FreeParts';
import { PersonChip } from './PersonChip';
import { StatusBadge } from './StatusBadge';

export type SetCardProps = {
    title: string;
    /** Replaces the plain name, e.g. with a line to rename the set. `title` still labels the card. */
    heading?: ReactNode;
    /** Who put the set together. */
    organiser?: string;
    /** Your own set shows the "You" chip as its runner. */
    isYours?: boolean;
    /** The people helping run the set, after its runner ("with Jo"). */
    helpers?: ReactNode;
    isTakingNames: boolean;
    /** Whether the jam as a whole is open. A set only says it's closed when that differs from the jam. */
    isJamTakingNames?: boolean;
    /** SetSongRow items. */
    children: ReactNode;
    /** Under the songs, e.g. "+ Add a song" and the set's own controls. */
    footer?: ReactNode;
    /** Where the set stands tonight ("On now", "2nd up"), in place of the free count or "Closed". */
    badge?: ReactNode;
    /** Its free parts out of all of them, shown as "5 free" while it's taking names. */
    freeParts?: { free: number; total: number };
};

/** A set on the sheet: its name with how many parts are free (or "Closed"), who runs it, and its songs. */
export function SetCard({
    title,
    heading,
    organiser,
    isYours = false,
    helpers,
    isTakingNames,
    isJamTakingNames = true,
    children,
    footer,
    badge,
    freeParts,
}: SetCardProps) {
    const isClosed = !isTakingNames && isJamTakingNames;
    const showsFreeParts = freeParts !== undefined && freeParts.total > 0 && isTakingNames && isJamTakingNames;

    return (
        <article className="paper rounded-[4px] px-4 py-3" aria-label={title}>
            {/* The name and how it's doing on the left, who runs it on the right (agreed 2026-12-20). */}
            <header className="mb-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b-[1.5px] border-ink pb-1.5">
                {heading ?? <h2 className="font-display text-lg font-bold">{title}</h2>}
                {badge ??
                    (isClosed ? (
                        <StatusBadge status="not-taking-names" label="Closed" />
                    ) : showsFreeParts ? (
                        <FreeParts free={freeParts.free} total={freeParts.total} />
                    ) : null)}
                {isYours || organiser || helpers ? (
                    <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isYours || organiser ? (
                            <span className="inline-flex items-center">
                                <span className="sr-only">Run by</span>
                                {isYours ? <PersonChip kind="you" /> : <PersonChip kind="someone" name={organiser} />}
                            </span>
                        ) : null}
                        {helpers ? (
                            <>
                                <span className="text-sm text-muted">with</span>
                                {helpers}
                            </>
                        ) : null}
                    </span>
                ) : null}
            </header>
            <ol>{children}</ol>
            {footer}
        </article>
    );
}
