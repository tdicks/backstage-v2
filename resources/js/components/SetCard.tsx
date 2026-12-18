import type { ReactNode } from 'react';
import { PersonChip } from './PersonChip';
import { StatusBadge } from './StatusBadge';

export type SetCardProps = {
    title: string;
    /** Who put the set together. */
    organiser?: string;
    /** Your own set shows the "You" chip as its runner. */
    isYours?: boolean;
    isTakingNames: boolean;
    /** SetSongRow items. */
    children: ReactNode;
};

/** A set on the sheet: its name, who runs it, whether it's taking names, and its songs. */
export function SetCard({ title, organiser, isYours = false, isTakingNames, children }: SetCardProps) {
    return (
        <article className="paper rounded-[4px] px-4 py-3" aria-label={title}>
            <header className="mb-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-b-[1.5px] border-ink pb-1.5">
                <h2 className="font-display text-lg font-bold">{title}</h2>
                {isYours || organiser ? (
                    <span className="inline-flex items-center">
                        <span className="sr-only">Run by</span>
                        {isYours ? <PersonChip kind="you" /> : <PersonChip kind="someone" name={organiser} />}
                    </span>
                ) : null}
                <StatusBadge status={isTakingNames ? 'taking-names' : 'not-taking-names'} className="ml-auto" />
            </header>
            <ol>{children}</ol>
        </article>
    );
}
