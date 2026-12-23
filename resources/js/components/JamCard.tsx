import { CalendarIcon, MapPinIcon, QueueListIcon } from '@heroicons/react/24/outline';
import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { Link } from '@tanstack/react-router';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { cameFrom } from '@/components/BackLink';
import { daysAway } from '@/features/sheet/JamHeader';
import type { JamSummary } from '@/features/sheet/queries';
import { jamDate, startTime } from '@/lib/dates';
import { jamStatus, StatusDot } from '@/lib/status';
import { listInWords } from '@/lib/words';

type Place = 'Home' | 'Jams';

function songs(count: number): string {
    return count === 1 ? '1 song' : `${count} songs`;
}

/** One fact under the jam's name, with the icon that means it (calendar = when, pin = where, list = sets). */
function Fact({ Icon, children }: { Icon: ComponentType<SVGProps<SVGSVGElement>>; children: ReactNode }) {
    return (
        <span className="mt-1 flex items-center gap-2 text-body">
            <Icon className="size-4 flex-none text-muted" aria-hidden="true" />
            <span className="min-w-0">{children}</span>
        </span>
    );
}

/** "4 sets · 2 parts free" while sign-ups are open, or "4 sets, featuring Soul corner". */
function SetsLine({ jam }: { jam: JamSummary }) {
    if (jam.sets_count === 0) {
        return <>No sets yet</>;
    }

    const sets = jam.sets_count === 1 ? '1 set' : `${jam.sets_count} sets`;
    const isOpen = jam.status !== 'in_session' && jam.is_taking_names && jam.free_parts_count > 0;

    return (
        <>
            {sets}
            {jam.featured_sets.length > 0 ? `, featuring ${listInWords([...jam.featured_sets])}` : null}
            {isOpen ? (
                <>
                    {' · '}
                    <span className="font-semibold text-action-ink">{jam.free_parts_count === 1 ? '1 part free' : `${jam.free_parts_count} parts free`}</span>
                </>
            ) : null}
        </>
    );
}

/** "You’re on 4 songs · Going", your own figure; Home leaves out going, since its question says it. */
function yourLine(jam: JamSummary, withAttendance: boolean): string | null {
    const parts: string[] = [];

    if (jam.your_song_count > 0) {
        parts.push(`You’re on ${songs(jam.your_song_count)}`);
    }

    if (withAttendance && jam.your_attendance === 'coming') {
        parts.push('Going');
    } else if (withAttendance && jam.your_attendance === 'not_coming') {
        parts.push('Not going');
    }

    return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * A jam coming up or on now, the same on Home and Jams (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/6uvdciSdwxvmSQBreMxbVY): where it stands, its name, then when, where and
 * its sets, each with its icon. Home puts its question (going, I'm here) in `children`, between the
 * facts and your row. Your row is the one blue thing and opens the sheet on your songs.
 */
export function JamCard({ jam, from, children }: { jam: JamSummary; from: Place; children?: ReactNode }) {
    const status = jamStatus(jam);
    const isLive = jam.status === 'in_session';
    const away = isLive ? null : daysAway(jam.starts_on);
    const time = jam.start_time ? startTime(jam.start_time) : null;
    const yours = yourLine(jam, from === 'Jams');
    const yoursHasSongs = jam.your_song_count > 0;

    return (
        <article aria-label={jam.name} className="paper rounded-[4px] px-4 pt-3">
            <Link
                to="/jams/$jamId"
                params={{ jamId: jam.id }}
                state={cameFrom(from)}
                className="-mx-1 flex items-center gap-2 rounded-[2px] px-1 pb-3 focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="min-w-0 flex-1">
                    <StatusDot status={status} className="text-muted" />
                    <b className="mt-1 block text-heading">{jam.name}</b>
                    <span className="mt-2 block">
                        <Fact Icon={CalendarIcon}>
                            {isLive ? `Tonight${time ? ` · started ${time}` : ''}` : [jamDate(jam.starts_on), time].filter(Boolean).join(' · ')}
                            {away ? <span className="text-muted">{` · ${away}`}</span> : null}
                        </Fact>
                        {jam.venue_name ? <Fact Icon={MapPinIcon}>{jam.venue_name}</Fact> : null}
                        <Fact Icon={QueueListIcon}>
                            <SetsLine jam={jam} />
                        </Fact>
                    </span>
                </span>
                <ChevronRightIcon className="size-5 flex-none text-muted" aria-hidden="true" />
            </Link>
            {children}
            {yours ? (
                <Link
                    to="/jams/$jamId"
                    params={{ jamId: jam.id }}
                    state={cameFrom(from)}
                    search={yoursHasSongs ? { show: 'yours' } : {}}
                    className="flex min-h-11 items-center justify-between gap-2 border-t border-rule text-body font-semibold text-you-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    {yours}
                    <ChevronRightIcon className="size-5 flex-none text-muted" aria-hidden="true" />
                </Link>
            ) : null}
        </article>
    );
}
