import { CalendarIcon, MapPinIcon, QueueListIcon } from '@heroicons/react/24/outline';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { cameFrom } from '@/components/BackLink';
import { Fact } from '@/components/Fact';
import { useUndo } from '@/components/UndoToast';
import { GoingLine } from '@/features/sheet/GoingLine';
import { daysAway } from '@/features/sheet/JamHeader';
import { useSetAttendance, type JamSummary } from '@/features/sheet/queries';
import { cn } from '@/lib/cn';
import { dayWordTitle, jamDate, timeSpan } from '@/lib/dates';
import { jamStatus, StatusDot } from '@/lib/status';
import { listInWords } from '@/lib/words';

type Place = 'Home' | 'Jams';

function songs(count: number): string {
    return count === 1 ? '1 song' : `${count} songs`;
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

/** A finished jam’s "You’re on 4 songs · Going": the jams still to come say going on its own line. */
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

function ordinal(place: number): string {
    const tens = place % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th');

    return `${place}${suffix}`;
}

/** Who runs the set and where it sits: "Jo Bloggs’s set · 1st up", "your set". */
function setDetail(set: JamSummary['your_sets'][number]): string {
    const whose = set.run_by === null ? 'your set' : `${set.run_by}’s set`;

    return set.place === null ? whose : `${whose} · ${ordinal(set.place)} up`;
}

/**
 * "You’re on 3 songs ⌄": unfolds in place to your songs, a group per set in running order with
 * your parts in blue, then "Show on jam page ›" (agreed 2026-12-24). A quick look: nothing in it
 * changes anything.
 */
function YourSongs({ jam, from, isOpen, onToggle }: { jam: JamSummary; from: Place; isOpen: boolean; onToggle: () => void }) {
    return (
        <div className="border-t border-rule">
            <button
                type="button"
                aria-expanded={isOpen}
                onClick={onToggle}
                className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-body font-semibold text-you-ink focus-visible:outline-2 focus-visible:outline-ink"
            >
                You’re on {songs(jam.your_song_count)}
                <ChevronDownIcon
                    className={cn('size-5 flex-none text-muted transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')}
                    aria-hidden="true"
                />
            </button>
            {isOpen ? (
                <div className="line-open">
                    <ul aria-label={`Your songs at ${jam.name}`} className="flex flex-col">
                        {jam.your_sets.map((set) => (
                            <li key={set.id} className="border-t border-rule py-2 first:border-t-0 first:pt-0">
                                {/* Who runs it and its place on their own line, so a long set name doesn't wrap into them. */}
                                <p className="text-body font-bold">{set.name}</p>
                                <p className="text-detail text-muted">{setDetail(set)}</p>
                                <ul aria-label={set.name} className="mt-1 ml-0.5 border-l-2 border-you-soft pl-2.5">
                                    {set.songs.map((song) => (
                                        <li
                                            key={song.id}
                                            className="flex min-h-8 items-start justify-between gap-2 border-t border-rule py-1.5 text-body first:border-t-0"
                                        >
                                            {/* A faint rule between songs and tags at the title's top, so a wrapped title reads as one song (agreed 2026-12-24). */}
                                            <span className="min-w-0">{song.title}</span>
                                            <span className="flex flex-none flex-col items-end gap-1">
                                                {song.parts.map((part) => (
                                                    <span key={part} className="rounded-[3px] bg-you-soft px-1.5 text-tag font-semibold text-you-ink">
                                                        {part}
                                                    </span>
                                                ))}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ul>
                    <Link
                        to="/jams/$jamId"
                        params={{ jamId: jam.id }}
                        state={cameFrom(from)}
                        search={{ show: 'yours' }}
                        className="flex min-h-11 items-center justify-between gap-2 border-t border-rule text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Show on jam page
                        <ChevronRightIcon className="size-5 flex-none text-muted" aria-hidden="true" />
                    </Link>
                </div>
            ) : null}
        </div>
    );
}

/** Are you going? on the card, the same line as at the top of the jam (agreed 2026-12-24). */
function CardGoingLine({ jam, from }: { jam: JamSummary; from: Place }) {
    const { tell } = useUndo();
    const setAttendance = useSetAttendance(jam.id, tell);

    if (jam.going === null) {
        return null;
    }

    return (
        <div className="pb-1">
            <GoingLine
                jamId={jam.id}
                from={from}
                answer={jam.your_attendance}
                going={jam.going}
                isFinished={false}
                canAnswer={true}
                onChange={(answer) => setAttendance.mutate(answer)}
                arrivingAt={jam.your_arriving_at}
                startTime={jam.start_time}
                endTime={jam.end_time}
            />
        </div>
    );
}

/**
 * A jam, the same card on Home and Jams (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/JWv47dve8rUuyWF28mYwFs): the jam ›, with where it stands, its name, when,
 * where and its sets; then Are you going?; then "You’re on 3 songs ⌄". Home puts I'm here in
 * `children` on the night, in place of going. A finished jam keeps one row, "You’re on 4 songs ›".
 */
export function JamCard({
    jam,
    from,
    isUnderMonth = false,
    isSongsOpen,
    onSongsToggle,
    children,
}: {
    jam: JamSummary;
    from: Place;
    /** Under a month heading, which says the year, so the date never does. */
    isUnderMonth?: boolean;
    /** A list keeps one card's songs open at a time; on its own the card keeps track itself. */
    isSongsOpen?: boolean;
    onSongsToggle?: () => void;
    children?: ReactNode;
}) {
    const [isOpenHere, setIsOpenHere] = useState(false);
    const status = jamStatus(jam);
    const isLive = jam.status === 'in_session';
    const isFinished = jam.status === 'finished';
    const away = isLive ? null : daysAway(jam.starts_on);
    const time = jam.start_time ? timeSpan(jam.start_time, jam.end_time) : null;
    const yours = isFinished ? yourLine(jam, from === 'Jams') : null;
    const hasSongs = !isFinished && jam.your_sets.length > 0;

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
                            {isLive
                                ? `${dayWordTitle(jam.day_word)}${time ? ` · started ${time}` : ''}`
                                : [jamDate(jam.starts_on, undefined, isUnderMonth ? false : 'auto'), time].filter(Boolean).join(' · ')}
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
            {children ?? (isFinished ? null : <CardGoingLine jam={jam} from={from} />)}
            {hasSongs ? (
                <YourSongs jam={jam} from={from} isOpen={isSongsOpen ?? isOpenHere} onToggle={onSongsToggle ?? (() => setIsOpenHere(!isOpenHere))} />
            ) : null}
            {yours ? (
                <Link
                    to="/jams/$jamId"
                    params={{ jamId: jam.id }}
                    state={cameFrom(from)}
                    search={jam.your_song_count > 0 ? { show: 'yours' } : {}}
                    className="flex min-h-11 items-center justify-between gap-2 border-t border-rule text-body font-semibold text-you-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    {yours}
                    <ChevronRightIcon className="size-5 flex-none text-muted" aria-hidden="true" />
                </Link>
            ) : null}
        </article>
    );
}
