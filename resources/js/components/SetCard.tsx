import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { CheckIcon, QueueListIcon } from '@heroicons/react/24/outline';
import { Children, useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { DeskHeading } from './DeskHeading';
import { Fact } from './Fact';
import { FreeParts } from './FreeParts';
import { signUpsClosed, StatusDot } from '@/lib/status';
import { WhoRuns, type Runner } from './WhoRuns';

export type SetCardProps = {
    title: string;
    /** Replaces the plain name, e.g. with a line to rename the set. `title` still labels the card. */
    heading?: ReactNode;
    /** Who put the set together. */
    organiser?: string;
    /** Their person, so their name can open their card (not for former members). */
    organiserId?: number;
    /**
     * The place you're on ("Friday jam"): names in the header open cards, coming back here. Only
     * on the page and an open card; a folded card unfolds wherever it's tapped (agreed 2026-12-26).
     */
    linkFrom?: string;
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
    /** Its free parts out of all of them, shown as "5 open parts" while it's taking names. */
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
    /**
     * `card` on a jam's sheet; `page` on the set's own page (agreed 2026-12-23, mock-up
     * https://claude.ai/artifact/QuhjbjbvMeY9CQnKbpeTPa): the name on the desk with `status`, a box
     * saying `where` it sits with what it's about and who runs it, then a Songs heading over the songs.
     */
    layout?: 'card' | 'page';
    /** Card: the name's heading level, one under the heading the cards sit beneath (3 under the jam page's "Sets and songs"). */
    level?: 2 | 3;
    /** Page: beside the name, e.g. "● Sign-ups open". */
    status?: ReactNode;
    /** Page: right of the name, e.g. the page's tips question mark. */
    titleAside?: ReactNode;
    /** Page: under the name and status, e.g. the page's intro tips. */
    tips?: ReactNode;
    /** Page: the box's first lines, which jam and when (`Fact`s). Card: under the description, e.g. on Sets. */
    where?: ReactNode;
    /** Card: at the right above the songs once it's open, e.g. "Manage set ›". */
    openLink?: ReactNode;
    /** Card: whether its songs show. Folded, it's the name, who runs it, the description and the facts. */
    isOpen?: boolean;
    /** Card: makes the name (and, folded, the whole card) open and fold it, with a ⌄ beside the name. */
    onToggle?: () => void;
    /** Card: how many songs it has, when only some of them are shown (under a filter). */
    songCount?: number;
    /** Card: how many of its songs you're on, as "✓ You're on 2 songs" under the facts. */
    yourSongCount?: number;
    /** Card, folded: under the facts, e.g. its first songs on Sets on a laptop. */
    preview?: ReactNode;
};

/** A set on the sheet: its name, who runs it, what it's about, its facts (songs, open parts, you), and its songs. */
export function SetCard({
    title,
    heading,
    organiser,
    organiserId,
    linkFrom,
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
    layout = 'card',
    level = 2,
    status,
    titleAside,
    tips,
    where,
    openLink,
    isOpen = true,
    onToggle,
    yourSongCount = 0,
    songCount: allSongCount,
    preview,
}: SetCardProps) {
    const songsId = useId();
    const isClosed = !isTakingNames && isJamTakingNames;
    const showsFreeParts = freeParts !== undefined && freeParts.total > 0 && isTakingNames && isJamTakingNames;

    const runBy = isYours || organiser;
    const songCount = allSongCount ?? Children.count(children);

    const CardHeading = level === 3 ? 'h3' : 'h2';

    if (layout === 'page') {
        const summary = [
            songCount === 1 ? '1 song' : `${songCount} songs`,
            isClosed
                ? 'closed'
                : showsFreeParts
                  ? freeParts.free === 0
                      ? 'full'
                      : freeParts.free === 1
                        ? '1 open part'
                        : `${freeParts.free} open parts`
                  : null,
        ]
            .filter(Boolean)
            .join(' · ');

        // On a laptop the set's page is two columns: these two halves go left and right of it (agreed 2026-12-30).
        return (
            <div className="flex flex-col gap-3 lg:contents">
                <div className="flex flex-col gap-3 lg:col-start-1">
                    <div>
                        {isFeatured ? (
                            <p className="text-tag font-bold tracking-[0.05em] text-desk-action uppercase">
                                <span aria-hidden="true">★</span> Featured
                            </p>
                        ) : null}
                        {/* The status sits under the title, never beside it (agreed 2026-12-28). */}
                        <div className="flex flex-col items-start gap-1">
                            <div className="flex min-w-0 items-center gap-1">
                                <div className="min-w-0">{heading ?? <h1 className="text-title text-desk-ink">{title}</h1>}</div>
                                {titleAside}
                            </div>
                            {status}
                        </div>
                    </div>
                    {tips}
                    <section
                        aria-label={`About ${title}`}
                        className={cn('paper relative rounded-[4px] px-4 py-3', isFeatured && 'ring-2 ring-feature', editingBar && 'ring-[2.5px] ring-action')}
                    >
                        {editingBar}
                        <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1 text-body">{where}</div>
                            {action}
                            {runByAction ? <span className="shrink-0">{runByAction}</span> : null}
                        </div>
                        {/* Where it stands tonight goes on a line of its own, so a long "1st up · about 18:00 if we
                            start on time" never squeezes the jam and date (user decision 2026-12-31). */}
                        {badge ? <div className="mt-1">{badge}</div> : null}
                        {runBy ? (
                            <div className="mt-1">
                                <WhoRuns
                                    owner={{ id: 'owner', name: organiser ?? '', isYou: isYours, personId: organiserId }}
                                    collaborators={collaborators}
                                    linkFrom={linkFrom}
                                />
                            </div>
                        ) : null}
                        {description}
                        {options ? <div className="mt-2">{options}</div> : null}
                        {note}
                    </section>
                </div>
                <div className="flex flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:pt-11">
                    {/* The same size as the desk headings elsewhere, one level under the set's name (agreed 2026-12-29). */}
                    <div className="-mb-1">
                        <DeskHeading action={<span className="text-detail text-desk-muted">{summary}</span>}>Songs</DeskHeading>
                    </div>
                    {/* Editing someone else's set marks the songs too: Edit unlocks them as well (agreed 2026-12-24). */}
                    <article className={cn('paper rounded-[4px] px-4 py-1', editingBar && 'ring-[2.5px] ring-action')} aria-label={title}>
                        <ol>{children}</ol>
                        {footer}
                    </article>
                </div>
            </div>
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
            {/* The name gets the whole width, with only the ⌄ beside it; the facts go under the description (agreed 2026-12-24). */}
            <header className={cn('pb-2', isOpen && 'border-b border-rule')}>
                {isFeatured ? (
                    <p className="text-tag font-bold tracking-[0.05em] text-action-ink uppercase">
                        <span aria-hidden="true" className="text-feature">
                            ★
                        </span>{' '}
                        Featured
                    </p>
                ) : null}
                {/* A cog sits left of the ⌄, as on the jam's own box (agreed 2026-12-24). */}
                <div className={cn('flex items-start gap-3', onToggle && action && 'relative')}>
                    <div className="min-w-0 flex-1">
                        {heading ??
                            (onToggle ? (
                                <CardHeading className="text-heading">
                                    <button
                                        type="button"
                                        onClick={onToggle}
                                        aria-expanded={isOpen}
                                        aria-controls={songsId}
                                        className={cn(
                                            'flex w-full items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-ink',
                                            // Folded, the whole card opens it.
                                            !isOpen && 'after:absolute after:inset-0',
                                        )}
                                    >
                                        <span className={cn('min-w-0 flex-1', action && 'pr-12')}>{title}</span>
                                        <ChevronDownIcon
                                            className={cn(
                                                'mt-1 size-5 flex-none text-muted transition-transform motion-reduce:transition-none',
                                                isOpen && 'rotate-180',
                                            )}
                                            aria-hidden="true"
                                        />
                                    </button>
                                </CardHeading>
                            ) : (
                                <CardHeading className="text-heading">{title}</CardHeading>
                            ))}
                    </div>
                    {onToggle && action ? <span className="absolute top-0 right-8">{action}</span> : action}
                </div>
                {runBy || runByAction ? (
                    <div className="mt-1 flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                            {runBy ? (
                                <WhoRuns
                                    owner={{ id: 'owner', name: organiser ?? '', isYou: isYours, personId: organiserId }}
                                    collaborators={collaborators}
                                    linkFrom={isOpen ? linkFrom : undefined}
                                />
                            ) : null}
                        </div>
                        {runByAction ? <span className="shrink-0">{runByAction}</span> : null}
                    </div>
                ) : null}
                {description ? <div className={cn(!isOpen && 'line-clamp-2')}>{description}</div> : null}
                {where ? <div className="mt-2">{where}</div> : null}
                <Fact Icon={QueueListIcon} className={where ? 'mt-1' : 'mt-2'}>
                    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        {songCount === 1 ? '1 song' : `${songCount} songs`}
                        {badge ? (
                            <>
                                <span aria-hidden="true">·</span>
                                {badge}
                            </>
                        ) : isClosed ? (
                            <>
                                <span aria-hidden="true">·</span>
                                <StatusDot status={signUpsClosed} className="text-muted" />
                            </>
                        ) : showsFreeParts ? (
                            <>
                                <span aria-hidden="true">·</span>
                                <FreeParts free={freeParts.free} total={freeParts.total} />
                            </>
                        ) : null}
                    </span>
                </Fact>
                {yourSongCount > 0 ? (
                    <Fact Icon={CheckIcon} className="mt-1 font-semibold text-you-ink [&_svg]:text-you-ink">
                        You’re on{' '}
                        {yourSongCount === songCount && songCount > 1 ? `all ${songCount}` : yourSongCount === 1 ? '1 song' : `${yourSongCount} songs`}
                    </Fact>
                ) : null}
            </header>
            {isOpen ? null : preview}
            <div id={songsId} hidden={!isOpen}>
                {options}
                {note}
                {isOpen ? <ol>{children}</ol> : null}
                {isOpen ? footer : null}
                {isOpen && openLink ? <div className="border-t border-rule">{openLink}</div> : null}
            </div>
        </article>
    );
}
