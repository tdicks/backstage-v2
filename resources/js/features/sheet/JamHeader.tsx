import { ArrowUpOnSquareIcon, CalendarIcon, ChevronDownIcon, MapPinIcon } from '@heroicons/react/20/solid';
import { CalendarIcon as CalendarFactIcon, Cog6ToothIcon, ClockIcon, MapPinIcon as MapPinFactIcon, UserIcon } from '@heroicons/react/24/outline';
import { Fact } from '@/components/Fact';
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Confirmation } from '@/components/Confirmation';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { dayWordTitle, jamDate, startTime, timeSpan } from '@/lib/dates';
import { jamStatus } from '@/lib/status';
import { JamOptions } from './JamOptions';
import { TitleWithTips, usePageTips } from '@/features/tips/PageTips';
import { messageOf, useDeleteJam, type JamSheet } from './queries';

/** "today", "tomorrow" or "in 4 days" for a jam in the next fortnight; nothing otherwise. */
export function daysAway(isoDate: string, today: Date = new Date()): string | null {
    const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
    const days = Math.round(
        (new Date(year, month - 1, day).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000,
    );

    if (days < 0 || days > 13) {
        return null;
    }

    return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** The jam's name, faintly underlined for people who can change it, like a line to write on. */
const detailLink =
    'inline-flex min-h-11 items-center gap-2 text-body font-semibold whitespace-nowrap text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function setsInWords(count: number): string {
    return count === 1 ? 'The jam’s set, and everyone’s names on the set' : `All ${count} sets at the jam, and everyone’s names on them`;
}

/**
 * The top of a jam's sheet (agreed 2026-12-22, mock-up https://claude.ai/artifact/1Qs8VMduVWB3BLf6fEeNTe):
 * the name on the desk as the page's title with a dot for where it stands, then a slim box with when
 * and where, what it's about, and `children` (Are you going?). The when-and-where row opens the
 * details: the address, Maps · Calendar · Share. Starts closed. Its host and admins change it under
 * the cog (`JamOptions`), which takes the place of Are you going? while open.
 */
export function JamHeader({ sheet, tonightLine, children }: { sheet: JamSheet; tonightLine?: ReactNode; children?: ReactNode }) {
    const { tell } = useUndo();
    const [isOpen, setIsOpen] = useState(false);
    // The jam's details are changed under the cog, like a set's (agreed 2026-12-24).
    const [isShowingOptions, setIsShowingOptions] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const canChange = sheet.abilities.update;
    const status = jamStatus(sheet);

    const share = () => {
        const url = `${window.location.origin}/jams/${sheet.id}`;

        if (typeof navigator.share === 'function') {
            void navigator.share({ title: sheet.name, url }).catch(() => undefined);
        } else {
            void navigator.clipboard?.writeText(url).then(
                () => tell('Link copied'),
                () => tell(url),
            );
        }
    };

    const when = jamDate(sheet.starts_on);
    const isLive = sheet.status === 'in_session';
    // No tips while the jam is on (agreed 2026-12-29): the question mark still brings them back.
    const tips = usePageTips('jam', { isPaused: isLive });
    const away = sheet.status === 'upcoming' ? daysAway(sheet.starts_on) : null;
    const host = sheet.host ? (sheet.host.kind === 'you' ? 'you' : sheet.host.name) : null;
    // A host who isn't an admin gets the cog for the Run sheet row alone (user decision 2027-01-01).
    const hasOptions = canChange || sheet.abilities.delete || sheet.abilities.plan;
    // The same line as any other day, with the song on now added (agreed 2026-12-25): tapping it goes to the song.
    const nowSongId = sheet.tonight?.now?.set_song_id;
    const songOnNow = nowSongId === undefined ? null : (sheet.sets.flatMap((set) => set.songs).find((song) => song.id === nowSongId) ?? null);

    return (
        <>
            {/* The status sits under the title, never beside it (agreed 2026-12-28). */}
            <div className="flex flex-col items-start gap-1 text-desk-ink">
                <TitleWithTips button={tips.button}>
                    <h1 className="text-title">{sheet.name}</h1>
                </TitleWithTips>
                <span className="inline-flex items-center gap-2 text-detail font-semibold">
                    <span className={cn('size-2 rounded-full', status.dot, status.isLive && 'ring-3 ring-on-air/25')} aria-hidden="true" />
                    {status.label}
                    {songOnNow ? (
                        <>
                            <span aria-hidden="true">·</span>
                            <button
                                type="button"
                                onClick={() => document.getElementById(`song-${songOnNow.id}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })}
                                className="inline-flex min-h-11 items-center underline decoration-desk-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink"
                            >
                                {songOnNow.title} ›
                            </button>
                        </>
                    ) : null}
                </span>
            </div>
            {tips.note}
            {/* On the jam's day, the one line with Run sheet › (agreed 2026-12-25). */}
            {tonightLine}
            <header className="paper relative flex flex-col rounded-[4px] px-4 pt-1 pb-3">
                {hasOptions ? (
                    <button
                        type="button"
                        aria-label="Jam options"
                        aria-expanded={isShowingOptions}
                        onClick={() => setIsShowingOptions(!isShowingOptions)}
                        className={cn(
                            'absolute top-1 right-10 inline-flex size-11 items-center justify-center rounded-[4px] focus-visible:outline-2 focus-visible:outline-ink',
                            isShowingOptions ? 'bg-ink/8 text-ink' : 'text-muted',
                        )}
                    >
                        <Cog6ToothIcon className="size-[22px]" aria-hidden="true" />
                    </button>
                ) : null}
                {/* One fact a line, with its icon, as on the jam and set cards (agreed 2026-12-23, mock-up https://claude.ai/artifact/MePkVYTZ7VFDrR3sVBGJN2). Tapping them opens the details. */}
                <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen(!isOpen)}
                    className={cn(
                        '-mx-1 flex min-h-11 items-start gap-2 rounded-[2px] px-1 py-2 text-left focus-visible:outline-2 focus-visible:outline-ink',
                        hasOptions && '[&>span:first-child]:pr-11',
                    )}
                >
                    <span className="flex min-w-0 flex-1 flex-col">
                        <Fact Icon={isLive ? ClockIcon : CalendarFactIcon}>
                            <b className="font-semibold">{isLive ? dayWordTitle(sheet.day_word) : when}</b>
                            {isLive && sheet.start_time ? ` · started ${startTime(sheet.start_time)}` : null}
                            {!isLive && sheet.start_time ? ` · ${timeSpan(sheet.start_time, sheet.end_time)}` : null}
                            {away ? <span className="text-muted">{` · ${away}`}</span> : null}
                        </Fact>
                        {sheet.venue ? (
                            <Fact Icon={MapPinFactIcon}>
                                {sheet.venue.name}
                                {isOpen && sheet.venue.address ? <span className="text-muted">{`, ${sheet.venue.address}`}</span> : null}
                            </Fact>
                        ) : null}
                        {host ? (
                            <Fact Icon={UserIcon}>
                                Hosted by <b className="font-semibold">{host}</b>
                            </Fact>
                        ) : null}
                    </span>
                    <ChevronDownIcon
                        className={cn('size-5 flex-none text-muted transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')}
                        aria-hidden="true"
                    />
                </button>
                {sheet.description ? <p className="mb-2 max-w-prose text-body whitespace-pre-line">{sheet.description}</p> : null}
                {isOpen ? (
                    <div className="line-open mb-2 flex flex-col border-t border-rule pt-1" role="group" aria-label={`${sheet.name}: details`}>
                        <div className="flex flex-wrap gap-x-4">
                            {sheet.venue ? (
                                <a href={sheet.venue.map_url} target="_blank" rel="noopener noreferrer" className={detailLink}>
                                    <MapPinIcon className="size-5" aria-hidden="true" />
                                    Maps
                                </a>
                            ) : null}
                            {sheet.status === 'finished' ? null : (
                                <a href={`/api/v1/jams/${sheet.id}/calendar`} aria-label={`Add ${sheet.name} to your calendar`} className={detailLink}>
                                    <CalendarIcon className="size-5" aria-hidden="true" />
                                    Calendar
                                </a>
                            )}
                            <button type="button" onClick={share} className={detailLink}>
                                <ArrowUpOnSquareIcon className="size-5" aria-hidden="true" />
                                Share
                            </button>
                        </div>
                    </div>
                ) : null}
                {isShowingOptions ? <JamOptions sheet={sheet} onDelete={sheet.abilities.delete ? () => setIsDeleting(true) : undefined} /> : children}
            </header>
            {sheet.abilities.delete ? <DeleteJam sheet={sheet} isConfirming={isDeleting} onKeep={() => setIsDeleting(false)} /> : null}
        </>
    );
}

/** Deleting the jam, from "Delete jam" in its details: confirmed by typing its name. */
function DeleteJam({ sheet, isConfirming, onKeep }: { sheet: JamSheet; isConfirming: boolean; onKeep: () => void }) {
    const { tell } = useUndo();
    const navigate = useNavigate();
    const deleteJam = useDeleteJam();

    const lose = sheet.sets.length > 0 ? [setsInWords(sheet.sets.length), 'Who said they’re coming'] : ['Who said they’re coming'];

    return (
        <Confirmation
            open={isConfirming}
            title={`Delete ${sheet.name}?`}
            lose={lose}
            keep="The songs stay in the songbook."
            confirmLabel="Delete jam"
            typeToConfirm={sheet.name}
            onKeep={onKeep}
            onConfirm={() => {
                onKeep();
                deleteJam.mutate(
                    { jamId: sheet.id, name: sheet.name },
                    {
                        onSuccess: () => {
                            tell(`Deleted ${sheet.name}`);
                            void navigate({ to: '/jams' });
                        },
                        onError: (error) => tell(messageOf(error, "Couldn't delete the jam.")),
                    },
                );
            }}
        />
    );
}
