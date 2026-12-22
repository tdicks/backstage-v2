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

/** How many finished jams show before "Show all". */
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

/** The Jams place: on now, coming up, and finished. Admins add jams in place under Coming up. */
export function JamList({ jams, canAddJam = false }: { jams: readonly JamSummary[]; canAddJam?: boolean }) {
    const [showAllFinished, setShowAllFinished] = useState(false);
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
                    <ul className="paper rounded-[4px] px-3">
                        {finishedShown.map((jam) => (
                            <li key={jam.id} className="border-b border-rule last:border-b-0">
                                <Link
                                    to="/jams/$jamId"
                                    params={{ jamId: jam.id }}
                                    state={cameFrom('Jams')}
                                    className="flex min-h-11 items-center justify-between gap-3 px-1 text-sm focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    <span className="font-semibold">{jam.name}</span>
                                    <span className="text-muted">
                                        {[
                                            jamDate(jam.starts_on),
                                            jam.played_songs_count > 0 ? `${songs(jam.played_songs_count)} played` : null,
                                            jam.your_song_count > 0 ? `you were on ${jam.your_song_count}` : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {finished.length > FINISHED_SHOWN && !showAllFinished ? (
                        <button
                            type="button"
                            className="min-h-11 px-1 text-sm font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
                            onClick={() => setShowAllFinished(true)}
                        >
                            Show all {finished.length}
                        </button>
                    ) : null}
                </section>
            ) : null}
        </div>
    );
}
