import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';
import { PersonChip } from './PersonChip';
import { StatusBadge } from './StatusBadge';

export type SetCardProps = {
    title: string;
    /** Who put the set together. */
    organiser?: string;
    isYours?: boolean;
    isTakingNames: boolean;
    /** SetSongRow items. */
    children: ReactNode;
};

/** A set on the sheet: its name, who runs it, whether it's taking names, and its songs. */
export function SetCard({ title, organiser, isYours = false, isTakingNames, children }: SetCardProps) {
    return (
        <article className={cn('rounded-xl border bg-surface px-4 py-3', isYours ? 'border-you' : 'border-line')} aria-label={title}>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1">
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
