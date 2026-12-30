import { cn } from '@/lib/cn';
import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { useState } from 'react';
import { DeskHeading } from '@/components/DeskHeading';
import { JamCard } from '@/components/JamCard';
import { byMonth, jamDate } from '@/lib/dates';
import { JamDetailsForm } from './JamDetailsForm';
import { RowSign, RowWords, rowList, rowTap } from '@/components/Row';
import type { JamSummary } from './queries';

/** How many finished jams show before "3 more". */
const FINISHED_SHOWN = 5;

function songs(count: number): string {
    return count === 1 ? '1 song' : `${count} songs`;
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
function FinishedRow({ jam, year, search }: { jam: JamSummary; year: number; search: string }) {
    const yours =
        jam.your_song_count === 0 ? null : jam.played_songs_count > 0 ? `you played ${jam.your_played_song_count}` : `you were on ${jam.your_song_count}`;

    return (
        <Link to="/jams/$jamId" params={{ jamId: jam.id }} state={cameFrom('Jams')} className={rowTap}>
            <RowWords
                title={jam.name}
                detail={
                    <>
                        {/* Under a year heading the date drops the year. */}
                        {jamDate(jam.starts_on, new Date(year, 0, 1))}
                        {jam.found_by ? (
                            <>
                                {' · '}
                                <Marked text={jam.found_by} search={search} />
                            </>
                        ) : null}
                        {jam.played_songs_count > 0 ? ` · ${songs(jam.played_songs_count)}` : null}
                        {yours ? (
                            <>
                                {' · '}
                                <span className="font-semibold whitespace-nowrap text-you-ink">{yours}</span>
                            </>
                        ) : null}
                    </>
                }
            />
            <RowSign kind="page" />
        </Link>
    );
}

/** The Jams place: on now, coming up by month, and finished. Admins add jams in place after the last month. */
/** Jams one under another; on a laptop beside the calendar (agreed 2026-12-30, board T1 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu). */
const jamGrid = 'flex flex-col gap-3';

/** Where the calendar goes to a jam: its card or finished row. */
export const jamAnchor = (jamId: number) => `jam-${jamId}`;
const anchored = 'scroll-mt-4 rounded-[4px]';

/** What was typed, picked out where it's found, as on Sets. */
function Marked({ text, search }: { text: string; search: string }) {
    const at = search === '' ? -1 : text.toLowerCase().indexOf(search.toLowerCase());

    if (at < 0) {
        return <>{text}</>;
    }

    return (
        <>
            {text.slice(0, at)}
            <mark className="rounded-[2px] bg-action-soft px-px text-inherit">{text.slice(at, at + search.length)}</mark>
            {text.slice(at + search.length)}
        </>
    );
}

/** Why a jam coming up was found, under its card, when it isn't its name. */
function FoundBy({ jam, search }: { jam: JamSummary; search: string }) {
    return jam.found_by ? (
        <p className="mt-1 px-1 text-detail text-desk-muted">
            <Marked text={jam.found_by} search={search} />
        </p>
    ) : null;
}

export function JamList({
    jams,
    canAddJam = false,
    showAllFinished: showAllInAddress,
    onShowAllFinished,
    search = '',
}: {
    /** While finding: every match shows, each saying why it was found. */
    search?: string;
    jams: readonly JamSummary[];
    canAddJam?: boolean;
    showAllFinished?: boolean;
    onShowAllFinished?: () => void;
}) {
    const [showAllHere, setShowAllHere] = useState(false);
    const showAllFinished = search !== '' || (showAllInAddress ?? showAllHere);
    /** The jam an admin is writing: 'new' until it has a date, then its id. */
    const [writing, setWriting] = useState<'new' | number | null>(null);
    // One card's songs open at a time, so the list doesn't grow under you.
    const [songsOpenFor, setSongsOpenFor] = useState<number | null>(null);
    const songsProps = (jamId: number) => ({
        isSongsOpen: songsOpenFor === jamId,
        onSongsToggle: () => setSongsOpenFor(songsOpenFor === jamId ? null : jamId),
    });
    const live = jams.filter((jam) => jam.status === 'in_session');
    const upcoming = jams.filter((jam) => jam.status === 'upcoming' && jam.id !== writing);
    const finished = jams.filter((jam) => jam.status === 'finished');
    const finishedShown = showAllFinished ? finished : finished.slice(0, FINISHED_SHOWN);

    return (
        <div className="flex flex-col gap-3">
            {live.length > 0 ? (
                <section aria-labelledby="jams-live">
                    <DeskHeading id="jams-live">On now</DeskHeading>
                    <div className={jamGrid}>
                        {live.map((jam) => (
                            <div key={jam.id} id={jamAnchor(jam.id)} className={anchored}>
                                <JamCard jam={jam} from="Jams" {...songsProps(jam.id)} />
                                <FoundBy jam={jam} search={search} />
                            </div>
                        ))}
                    </div>
                </section>
            ) : null}
            {/* Coming up, a heading a month, the year only when it isn't this one (agreed 2026-12-24, mock-up https://claude.ai/artifact/Ti1NWXMZzCX4wht5XZYAJi). */}
            <section aria-label="Coming up" className="flex flex-col gap-3">
                {byMonth(upcoming, (jam) => jam.starts_on).map(({ month, heading, items }) => (
                    <section key={month} aria-labelledby={`jams-${month}`}>
                        <DeskHeading id={`jams-${month}`}>{heading}</DeskHeading>
                        <div className={jamGrid}>
                            {items.map((jam) => (
                                <div key={jam.id} id={jamAnchor(jam.id)} className={anchored}>
                                    <JamCard jam={jam} from="Jams" isUnderMonth {...songsProps(jam.id)} />
                                    <FoundBy jam={jam} search={search} />
                                </div>
                            ))}
                        </div>
                    </section>
                ))}
                {upcoming.length === 0 && writing === null && search === '' ? <p className="mt-2 text-body text-desk-muted">No jams coming up yet.</p> : null}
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
            </section>
            {finished.length > 0 ? (
                <section aria-labelledby="jams-finished" className="flex flex-col">
                    <DeskHeading id="jams-finished">Finished</DeskHeading>
                    {byYear(finishedShown).map(({ year, jams: inYear }, index) => (
                        <div key={year} className="flex flex-col">
                            {year !== thisYear ? <h3 className="mt-4 mb-2 text-body font-bold text-desk-muted">{year}</h3> : null}
                            <ul className={cn('paper rounded-[4px] px-4', rowList)}>
                                {inYear.map((jam) => (
                                    <li key={jam.id} id={jamAnchor(jam.id)} className={anchored}>
                                        <FinishedRow jam={jam} year={year} search={search} />
                                    </li>
                                ))}
                                {index === byYear(finishedShown).length - 1 && finished.length > finishedShown.length ? (
                                    <li>
                                        <button
                                            type="button"
                                            className="min-h-11 text-body font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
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
