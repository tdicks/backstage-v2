import { ArrowLeftIcon, ArrowRightIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { jamStatus } from '@/lib/status';
import type { JamSummary } from './queries';

const weekdays = [
    ['M', 'Monday'],
    ['T', 'Tuesday'],
    ['W', 'Wednesday'],
    ['T', 'Thursday'],
    ['F', 'Friday'],
    ['S', 'Saturday'],
    ['S', 'Sunday'],
] as const;

/** "2027-01-15" for a local date. */
function dayKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The month the calendar opens on: the next jam's (or the one on now), else the latest finished one's, else this month. */
function startMonth(jams: readonly JamSummary[], today: Date): Date {
    const next = jams.filter((jam) => jam.status !== 'finished').sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
    const latest = [...jams].sort((a, b) => b.starts_on.localeCompare(a.starts_on))[0];
    const from = (next ?? latest) ? new Date(`${(next ?? latest)?.starts_on}T00:00:00`) : today;

    return new Date(from.getFullYear(), from.getMonth(), 1);
}

/** A month's days in weeks from Monday, with nulls before the 1st and after the last day. */
function weeksOf(month: Date): (Date | null)[][] {
    const first = (month.getDay() + 6) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = [
        ...Array<null>(first).fill(null),
        ...Array.from({ length: days }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1)),
    ];

    while (cells.length % 7 !== 0) {
        cells.push(null);
    }

    return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/**
 * A month on Jams on a laptop (agreed 2026-12-30, board T1 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
 * a jam's day is ringed, with its status dot; a day you're going is filled in your colour; today is
 * outlined. ← → move a month. Picking a jam's day goes to that jam in the list.
 */
export function JamCalendar({ jams, onPick, today = new Date() }: { jams: readonly JamSummary[]; onPick: (jam: JamSummary) => void; today?: Date }) {
    const [month, setMonth] = useState(() => startMonth(jams, today));
    const byDay = new Map<string, JamSummary>();
    jams.forEach((jam) => byDay.has(jam.starts_on) || byDay.set(jam.starts_on, jam));
    const todayKey = dayKey(today);
    const monthName = month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const shown = jams.filter((jam) => jam.starts_on.startsWith(dayKey(month).slice(0, 7)));
    const statuses = [...new Map(shown.map((jam) => jamStatus(jam)).map((status) => [status.label, status])).values()];
    const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
    const arrow = 'flex size-11 items-center justify-center rounded-[4px] text-ink focus-visible:outline-2 focus-visible:outline-ink';

    return (
        <section aria-label="Calendar" className="paper rounded-[4px] px-4 py-3">
            <div className="flex items-center justify-between">
                <span className="text-body font-bold" aria-live="polite">
                    {monthName}
                </span>
                <span className="-mr-2 flex">
                    <button type="button" className={arrow} aria-label="Earlier month" onClick={() => move(-1)}>
                        <ArrowLeftIcon className="size-5" aria-hidden="true" />
                    </button>
                    <button type="button" className={arrow} aria-label="Later month" onClick={() => move(1)}>
                        <ArrowRightIcon className="size-5" aria-hidden="true" />
                    </button>
                </span>
            </div>
            <table className="w-full table-fixed border-collapse text-center">
                <thead>
                    <tr>
                        {weekdays.map(([letter, name]) => (
                            <th key={name} scope="col" className="pb-1 text-tag font-bold text-muted">
                                <abbr title={name} className="no-underline">
                                    {letter}
                                </abbr>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {weeksOf(month).map((week, index) => (
                        <tr key={index}>
                            {week.map((day, column) => {
                                if (day === null) {
                                    return <td key={column} />;
                                }

                                const key = dayKey(day);
                                const jam = byDay.get(key);
                                const isGoing = jam?.your_attendance === 'coming';
                                const round = 'relative mx-auto flex size-9 items-center justify-center rounded-full text-body';

                                return (
                                    <td key={column} className="py-0.5">
                                        {jam ? (
                                            <button
                                                type="button"
                                                onClick={() => onPick(jam)}
                                                aria-label={`${jam.name}, ${day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${isGoing ? ', you’re going' : ''}`}
                                                className={cn(
                                                    round,
                                                    'font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                                    isGoing ? 'bg-you-ink text-white' : 'shadow-[inset_0_0_0_2px_var(--color-ink)]',
                                                )}
                                            >
                                                {day.getDate()}
                                                <span
                                                    aria-hidden="true"
                                                    className={cn('absolute bottom-1 size-1.5 rounded-full', isGoing ? 'bg-white' : jamStatus(jam).dot)}
                                                />
                                            </button>
                                        ) : (
                                            <span
                                                aria-current={key === todayKey ? 'date' : undefined}
                                                className={cn(
                                                    round,
                                                    key === todayKey && 'shadow-[inset_0_0_0_1.5px_var(--color-muted)]',
                                                    key < todayKey && 'text-muted/70',
                                                )}
                                            >
                                                {day.getDate()}
                                            </span>
                                        )}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            <ul aria-label="Key" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-rule pt-2 text-detail text-muted">
                <li className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-4 rounded-full shadow-[inset_0_0_0_2px_var(--color-ink)]" />A jam
                </li>
                <li className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-4 rounded-full bg-you-ink" />
                    You’re going
                </li>
                {statuses.map((status) => (
                    <li key={status.label} className="flex items-center gap-1.5">
                        <span aria-hidden="true" className={cn('size-2 rounded-full', status.dot)} />
                        {status.label}
                    </li>
                ))}
            </ul>
        </section>
    );
}
