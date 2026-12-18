import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { StatusBadge } from '@/components/StatusBadge';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import type { JamSummary } from './queries';

/** How many finished jams show before "Show all". */
const FINISHED_SHOWN = 5;

function songs(count: number): string {
    return count === 1 ? '1 song' : `${count} songs`;
}

/** What's in a jam for the person looking, e.g. "You're on 4 songs · Coming". */
function yourLine(jam: JamSummary): string | null {
    const parts: string[] = [];

    if (jam.your_song_count > 0) {
        parts.push(`You're on ${songs(jam.your_song_count)}`);
    }

    if (jam.your_attendance === 'coming') {
        parts.push('Coming');
    } else if (jam.your_attendance === 'not_coming') {
        parts.push('Not coming');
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
            className={cn(
                'block rounded-[4px] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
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
                {isLive ? 'Tonight' : jamDate(jam.starts_on)} · {jam.sets_count === 1 ? '1 set' : `${jam.sets_count} sets`}
            </p>
            {line ? <p className={cn('mt-1 text-sm font-semibold', isLive ? '' : 'text-you-ink')}>{line}</p> : null}
        </Link>
    );
}

/** The Jams place: on now, coming up, and finished. */
export function JamList({ jams }: { jams: readonly JamSummary[] }) {
    const [showAllFinished, setShowAllFinished] = useState(false);
    const live = jams.filter((jam) => jam.status === 'in_session');
    const upcoming = jams.filter((jam) => jam.status === 'upcoming');
    const finished = jams.filter((jam) => jam.status === 'finished');
    const finishedShown = showAllFinished ? finished : finished.slice(0, FINISHED_SHOWN);

    return (
        <div className="flex flex-col gap-6">
            {live.length > 0 ? (
                <section aria-labelledby="jams-live" className="flex flex-col gap-3">
                    <h2 id="jams-live" className="text-sm font-semibold text-muted">
                        On now
                    </h2>
                    {live.map((jam) => (
                        <JamCard key={jam.id} jam={jam} />
                    ))}
                </section>
            ) : null}
            <section aria-labelledby="jams-upcoming" className="flex flex-col gap-3">
                <h2 id="jams-upcoming" className="text-sm font-semibold text-muted">
                    Coming up
                </h2>
                {upcoming.length > 0 ? upcoming.map((jam) => <JamCard key={jam.id} jam={jam} />) : <p className="text-sm text-muted">No jams coming up yet.</p>}
            </section>
            {finished.length > 0 ? (
                <section aria-labelledby="jams-finished">
                    <h2 id="jams-finished" className="mb-1 text-sm font-semibold text-muted">
                        Finished
                    </h2>
                    <ul className="border-t border-line">
                        {finishedShown.map((jam) => (
                            <li key={jam.id} className="border-b border-line">
                                <Link
                                    to="/jams/$jamId"
                                    params={{ jamId: jam.id }}
                                    className="flex min-h-11 items-center justify-between gap-3 px-1 text-sm focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    <span className="font-semibold">{jam.name}</span>
                                    <span className="text-muted">
                                        {jamDate(jam.starts_on)}
                                        {jam.your_song_count > 0 ? ` · you played ${jam.your_song_count}` : ''}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {finished.length > FINISHED_SHOWN && !showAllFinished ? (
                        <button type="button" className="min-h-11 px-1 text-sm font-semibold text-muted" onClick={() => setShowAllFinished(true)}>
                            Show all {finished.length}
                        </button>
                    ) : null}
                </section>
            ) : null}
        </div>
    );
}
