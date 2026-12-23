import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { useState } from 'react';
import { StatusBadge } from '@/components/StatusBadge';
import { DeskHeading } from '@/components/DeskHeading';
import { Featuring } from '@/components/Featuring';
import { cn } from '@/lib/cn';
import { jamDate, startTime } from '@/lib/dates';
import { JamDetailsForm } from './JamDetailsForm';
import type { JamSummary } from './queries';

/** How many finished jams show before "3 more". */
const FINISHED_SHOWN = 5;

function songs(count: number): string {
    return count === 1 ? '1 song' : `${count} songs`;
}

/** What's in a jam for the person looking, e.g. "You're on 4 songs · Going". */
function yourLine(jam: JamSummary): string | null {
    const parts: string[] = [];

    if (jam.your_song_count > 0) {
        parts.push(`You're on ${songs(jam.your_song_count)}`);
    }

    if (jam.your_attendance === 'coming') {
        parts.push('Going');
    } else if (jam.your_attendance === 'not_coming') {
        parts.push('Not going');
    }

    return parts.length > 0 ? parts.join(' · ') : null;
}

function JamCard({ jam }: { jam: JamSummary }) {
    const isLive = jam.status === 'in_session';
    const line = yourLine(jam);

    return (
        <Link
            to="/jams/$jamId"
            params={{ jamId: jam.id }}
            state={cameFrom('Jams')}
            className={cn(
                'block rounded-[4px] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink',
                isLive ? 'bg-live text-live-ink' : 'paper',
            )}
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-display text-lg font-bold">{jam.name}</h3>
                <StatusBadge
                    className="ml-auto"
                    status={isLive ? 'on-now' : jam.is_taking_names ? 'taking-names' : 'not-taking-names'}
                    label={isLive ? 'In session' : undefined}
                />
            </div>
            <p className={cn('text-sm', isLive ? 'opacity-80' : 'text-muted')}>
                {[
                    isLive ? 'Tonight' : jamDate(jam.starts_on),
                    jam.start_time ? startTime(jam.start_time) : null,
                    jam.venue_name,
                    jam.sets_count === 0 ? 'No sets yet' : jam.sets_count === 1 ? '1 set' : `${jam.sets_count} sets`,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
            <Featuring sets={jam.featured_sets} className={isLive ? '' : 'text-ink'} />
            {!isLive && jam.is_taking_names && jam.free_parts_count > 0 ? (
                <p className="text-sm font-semibold text-action-ink">{jam.free_parts_count === 1 ? '1 part free' : `${jam.free_parts_count} parts free`}</p>
            ) : null}
            {line ? <p className={cn('mt-1 text-sm font-semibold', isLive ? '' : 'text-you-ink')}>{line}</p> : null}
        </Link>
    );
}

const thisYear = new Date().getFullYear();

/** Finished jams in years, newest first; each earlier year gets a heading and its own card. */
function byYear(jams: readonly JamSummary[]): { year: number; jams: JamSummary[] }[] {
    const years: { year: number; jams: JamSummary[] }[] = [];

    for (const jam of jams) {
        const year = Number(jam.starts_on.slice(0, 4));
        const last = years.at(-1);

        if (last?.year === year) {
            last.jams.push(jam);
        } else {
            years.push({ year, jams: [jam] });
        }
    }

    return years;
}

/**
 * A finished jam: its name over "Mon 21 Dec · 11 songs · you played 9", with your figure in your
 * colour, the one thing to scan for (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/9EUJaG8mS88BxnMg5vebdZ). Where nothing was marked played (some v1
 * imports) it says "you were on 13".
 */
function FinishedRow({ jam, year }: { jam: JamSummary; year: number }) {
    const yours =
        jam.your_song_count === 0 ? null : jam.played_songs_count > 0 ? `you played ${jam.your_played_song_count}` : `you were on ${jam.your_song_count}`;

    return (
        <Link
            to="/jams/$jamId"
            params={{ jamId: jam.id }}
            state={cameFrom('Jams')}
            className="flex items-center gap-2.5 py-2.5 focus-visible:outline-2 focus-visible:outline-ink"
        >
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-snug font-semibold">{jam.name}</span>
                <span className="block text-[13px] text-muted">
                    {/* Under a year heading the date drops the year. */}
                    {jamDate(jam.starts_on, new Date(year, 0, 1))}
                    {jam.played_songs_count > 0 ? ` · ${songs(jam.played_songs_count)}` : null}
                    {yours ? (
                        <>
                            {' · '}
                            <span className="font-semibold whitespace-nowrap text-you-ink">{yours}</span>
                        </>
                    ) : null}
                </span>
            </span>
            <ChevronRightIcon className="size-[18px] flex-none text-muted/70" aria-hidden="true" />
        </Link>
    );
}

/** The Jams place: on now, coming up, and finished. Admins add jams in place under Coming up. */
export function JamList({
    jams,
    canAddJam = false,
    showAllFinished: showAllInAddress,
    onShowAllFinished,
}: {
    jams: readonly JamSummary[];
    canAddJam?: boolean;
    showAllFinished?: boolean;
    onShowAllFinished?: () => void;
}) {
    const [showAllHere, setShowAllHere] = useState(false);
    const showAllFinished = showAllInAddress ?? showAllHere;
    /** The jam an admin is writing: 'new' until it has a date, then its id. */
    const [writing, setWriting] = useState<'new' | number | null>(null);
    const live = jams.filter((jam) => jam.status === 'in_session');
    const upcoming = jams.filter((jam) => jam.status === 'upcoming' && jam.id !== writing);
    const finished = jams.filter((jam) => jam.status === 'finished');
    const finishedShown = showAllFinished ? finished : finished.slice(0, FINISHED_SHOWN);

    return (
        <div className="flex flex-col gap-3">
            {live.length > 0 ? (
                <section aria-labelledby="jams-live">
                    <DeskHeading id="jams-live">On now</DeskHeading>
                    <div className="flex flex-col gap-3">
                        {live.map((jam) => (
                            <JamCard key={jam.id} jam={jam} />
                        ))}
                    </div>
                </section>
            ) : null}
            <section aria-labelledby="jams-upcoming">
                <DeskHeading id="jams-upcoming">Coming up</DeskHeading>
                <div className="flex flex-col gap-3">
                    {upcoming.length > 0 ? (
                        upcoming.map((jam) => <JamCard key={jam.id} jam={jam} />)
                    ) : writing === null ? (
                        <p className="text-sm text-desk-muted">No jams coming up yet.</p>
                    ) : null}
                    {writing !== null ? (
                        <div className="paper rounded-[4px] p-4 outline-2 outline-offset-2 outline-you-ink" aria-label="New jam" role="group">
                            <JamDetailsForm
                                jamId={writing === 'new' ? null : writing}
                                onCreated={(sheet) => setWriting(sheet.id)}
                                onDone={() => setWriting(null)}
                            />
                        </div>
                    ) : canAddJam ? (
                        <button
                            type="button"
                            onClick={() => setWriting('new')}
                            className="min-h-14 rounded-[4px] border-[1.5px] border-dashed border-desk-action/70 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                        >
                            + New jam
                        </button>
                    ) : null}
                </div>
            </section>
            {finished.length > 0 ? (
                <section aria-labelledby="jams-finished" className="flex flex-col">
                    <DeskHeading id="jams-finished">Finished</DeskHeading>
                    {byYear(finishedShown).map(({ year, jams: inYear }, index) => (
                        <div key={year} className="flex flex-col">
                            {year !== thisYear ? <h3 className="mx-0.5 mt-3.5 mb-1.5 text-[12.5px] font-semibold text-desk-ink/70">{year}</h3> : null}
                            <ul className="paper rounded-[4px] px-3.5">
                                {inYear.map((jam) => (
                                    <li key={jam.id} className="border-b border-rule last:border-b-0">
                                        <FinishedRow jam={jam} year={year} />
                                    </li>
                                ))}
                                {index === byYear(finishedShown).length - 1 && finished.length > finishedShown.length ? (
                                    <li className="border-t border-rule">
                                        <button
                                            type="button"
                                            className="min-h-11 text-sm font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                                            onClick={() => (onShowAllFinished ? onShowAllFinished() : setShowAllHere(true))}
                                        >
                                            {finished.length - finishedShown.length} more
                                        </button>
                                    </li>
                                ) : null}
                            </ul>
                        </div>
                    ))}
                </section>
            ) : null}
        </div>
    );
}
