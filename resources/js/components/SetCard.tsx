import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { FreeParts } from './FreeParts';
import { StatusBadge } from './StatusBadge';
import { WhoRuns, type Runner } from './WhoRuns';

export type SetCardProps = {
    title: string;
    /** Replaces the plain name, e.g. with a line to rename the set. `title` still labels the card. */
    heading?: ReactNode;
    /** Who put the set together. */
    organiser?: string;
    /** Featured by the jam's host or an admin: a gold edge and "★ Featured" above the name. */
    isFeatured?: boolean;
    /** Your own set says "Your set". */
    isYours?: boolean;
    /** The people collaborating on the set, after who started it ("with Jo and Sam"). */
    collaborators?: Runner[];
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
    /** At the end of the name's line, e.g. the Edit button for the jam's host and admins. */
    action?: ReactNode;
    /** Across the top while the jam's host or an admin is editing someone else's set; outlines the card. */
    editingBar?: ReactNode;
    /** Between the header and the songs, e.g. who can see a planned set. */
    note?: ReactNode;
    /** At the right of the line with who runs it, e.g. the set's Options. */
    runByAction?: ReactNode;
    /** Under who runs it: what the set's about, or a line to write that on. */
    description?: ReactNode;
    /** Just under the header, e.g. the set's options once opened. */
    options?: ReactNode;
    /** In place of the whole card's body, e.g. while reordering its songs. */
    replaces?: ReactNode;
};

/** A set on the sheet: its name with how many parts are free (or "Closed"), who runs the set under that, and its songs. */
export function SetCard({
    title,
    heading,
    organiser,
    isYours = false,
    collaborators = [],
    isFeatured = false,
    isTakingNames,
    isJamTakingNames = true,
    children,
    footer,
    badge,
    freeParts,
    action,
    editingBar,
    note,
    runByAction,
    description,
    options,
    replaces,
}: SetCardProps) {
    const isClosed = !isTakingNames && isJamTakingNames;
    const showsFreeParts = freeParts !== undefined && freeParts.total > 0 && isTakingNames && isJamTakingNames;

    const runBy = isYours || organiser;

    if (replaces) {
        return (
            <article className="paper overflow-hidden rounded-[4px]" aria-label={title}>
                {replaces}
            </article>
        );
    }

    return (
        <article
            className={cn(
                'paper relative rounded-[4px] px-4 py-3',
                isFeatured && 'ring-2 ring-feature before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:rounded-l-[4px] before:bg-feature',
                editingBar && 'ring-[2.5px] ring-action',
            )}
            aria-label={title}
        >
            {editingBar}
            {/* The name gets its own line with how the set is doing on the right; who runs it goes under it, so long names fit (agreed 2026-12-21). */}
            <header className="mb-0.5 border-b-[1.5px] border-ink pb-1.5">
                {isFeatured ? (
                    <p className="text-[11.5px] font-bold tracking-[0.05em] text-action-ink uppercase">
                        <span aria-hidden="true" className="text-feature">
                            ★
                        </span>{' '}
                        Featured
                    </p>
                ) : null}
                <div className="flex items-start gap-2.5">
                    <div className="min-w-0 flex-1">{heading ?? <h2 className="font-display text-lg leading-tight font-bold">{title}</h2>}</div>
                    {badge ??
                        (isClosed ? (
                            <span className="mt-0.5 shrink-0">
                                <StatusBadge status="not-taking-names" label="Closed" />
                            </span>
                        ) : showsFreeParts ? (
                            <span className="mt-0.5 shrink-0">
                                <FreeParts free={freeParts.free} total={freeParts.total} />
                            </span>
                        ) : null)}
                    {action}
                </div>
                {runBy || runByAction ? (
                    <div className="mt-1 flex items-start gap-2.5">
                        <div className="min-w-0 flex-1">
                            {runBy ? <WhoRuns owner={{ id: 'owner', name: organiser ?? '', isYou: isYours }} collaborators={collaborators} /> : null}
                        </div>
                        {runByAction ? <span className="shrink-0">{runByAction}</span> : null}
                    </div>
                ) : null}
                {description}
            </header>
            {options}
            {note}
            <ol>{children}</ol>
            {footer}
        </article>
    );
}
