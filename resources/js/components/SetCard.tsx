import type { ReactNode } from 'react';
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
    /** Where the set stands tonight ("On now", "2nd up"), in place of the sign-ups badge. */
    badge?: ReactNode;
};

/** A set on the sheet: its name, who runs it, its songs, and a badge if its sign-ups are closed while the jam's are open. */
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
}: SetCardProps) {
    return (
        <article className="paper rounded-[4px] px-4 py-3" aria-label={title}>
            <header className="mb-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-b-[1.5px] border-ink pb-1.5">
                {heading ?? <h2 className="font-display text-lg font-bold">{title}</h2>}
                {isYours || organiser ? (
                    <span className="inline-flex items-center">
                        <span className="sr-only">Run by</span>
                        {isYours ? <PersonChip kind="you" /> : <PersonChip kind="someone" name={organiser} />}
                    </span>
                ) : null}
                {helpers ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="text-sm text-muted">with</span>
                        {helpers}
                    </span>
                ) : null}
                {badge ?? (!isTakingNames && isJamTakingNames ? <StatusBadge status="not-taking-names" className="ml-auto" /> : null)}
            </header>
            <ol>{children}</ol>
            {footer}
        </article>
    );
}
