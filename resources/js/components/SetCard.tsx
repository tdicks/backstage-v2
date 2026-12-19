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
    /** SetSongRow items. */
    children: ReactNode;
    /** Under the songs, e.g. "+ Add a song" and the set's own controls. */
    footer?: ReactNode;
};

/** A set on the sheet: its name, who runs it, whether its sign-ups are open, and its songs. */
export function SetCard({ title, heading, organiser, isYours = false, helpers, isTakingNames, children, footer }: SetCardProps) {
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
                <StatusBadge status={isTakingNames ? 'taking-names' : 'not-taking-names'} className="ml-auto" />
            </header>
            <ol>{children}</ol>
            {footer}
        </article>
    );
}
