import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import type { JamSheet, SheetSet } from './queries';
import { firstFree, isStillToCome, ordinal, setsInRunningOrder, upcoming, whosOn, yourNextTurn, yourTurnInWords, type SetTonight } from './tonight';
import { useTonight, type TonightWrite } from './tonightQueries';

const primary =
    'inline-flex min-h-11 items-center gap-1.5 rounded-[3px] bg-live-ink px-4 font-semibold text-live focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink disabled:opacity-60';
const ghost =
    'inline-flex min-h-11 items-center rounded-[3px] border border-live-ink/50 px-3.5 text-sm font-semibold text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
const small =
    'inline-flex min-h-10 items-center rounded-[3px] border border-live-ink/45 px-3 text-sm font-semibold text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
const arrow =
    'inline-grid size-10 place-items-center rounded-[3px] border border-live-ink/40 text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';

function Dot() {
    return <span className="size-2 rounded-full bg-emerald-400 ring-3 ring-emerald-400/25 motion-safe:animate-pulse" aria-hidden="true" />;
}

/**
 * The Now strip, pinned to the top of the sheet on the jam's day. Before it goes live: when it
 * will, and Start now for the host. While it's on: the song on now and who's on it, when you're up,
 * Next song, Skip and ending the set for whoever's on stage, and the running order for everyone.
 * On a wide screen it's a column beside the sheet, with the next few songs.
 */
export function NowStrip({ sheet }: { sheet: JamSheet }) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(sheet.id, tell);
    const [isShowingOrder, setIsShowingOrder] = useState(false);
    const tonight = sheet.tonight;

    if (tonight === null) {
        return null;
    }

    const write = (change: TonightWrite) => night.mutateAsync(change).catch(() => null);
    const isLive = sheet.status === 'in_session';
    const list = upcoming(sheet);
    const now = isLive ? (list[0] ?? null) : null;
    const after = now ? list[1] : undefined;
    const turn = isLive ? yourNextTurn(list) : null;

    const moveOn = (kind: 'next' | 'skip' | 'end-set') => {
        if (!now) {
            return;
        }

        void write({ kind, from: now.song.id }).then((answer) => {
            if (!answer) {
                return;
            }

            const nowAfterId = answer.sheet.tonight?.now?.set_song_id;
            const nowAfter = answer.sheet.sets.flatMap((set) => set.songs).find((song) => song.id === nowAfterId);
            const then = nowAfter ? ` · ${nowAfter.title} is on` : '';
            const message =
                kind === 'next' ? `${now.song.title} played${then}` : kind === 'skip' ? `Skipped ${now.song.title}${then}` : `Ended ${now.set.name}${then}`;

            offerUndo({ message, onUndo: () => void write({ kind: 'back', setSongId: now.song.id }) });
        });
    };

    return (
        <section
            aria-label={isLive ? 'Now' : 'Tonight'}
            className="rounded-[4px] bg-live px-4 pt-2.5 pb-3 text-live-ink shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]"
        >
            {isLive ? (
                now ? (
                    <>
                        <p className="flex items-center gap-1.5 text-xs font-semibold opacity-85">
                            <Dot />
                            Now · {now.set.name}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-display text-[22px] leading-tight font-bold lg:text-3xl">
                            {now.song.title}
                            <span className="font-sans text-sm font-normal opacity-80">{now.song.artist}</span>
                        </p>
                        {now.song.slots.length > 0 ? <p className="mt-1 text-[13.5px] opacity-90 lg:text-base">{whosOn(now.song)}</p> : null}
                    </>
                ) : (
                    <p className="flex items-center gap-1.5 py-1 text-sm font-semibold">
                        <Dot />
                        That's everything on the sheet.
                    </p>
                )
            ) : (
                <div className="flex flex-col gap-2 py-1">
                    <p className="text-sm font-semibold">Tonight · goes live at {tonight.goes_live_at} by itself</p>
                    {sheet.abilities.start_jam ? (
                        <button
                            type="button"
                            className={cn(primary, 'self-start')}
                            onClick={() =>
                                void write({ kind: 'start' }).then(
                                    (answer) => answer && offerUndo({ message: `${sheet.name} is live`, onUndo: () => void write({ kind: 'unstart' }) }),
                                )
                            }
                        >
                            Start now
                        </button>
                    ) : null}
                </div>
            )}

            {turn ? (
                <p className="mt-2.5 rounded-[3px] bg-you-soft px-2.5 py-2 text-sm font-semibold text-you-ink">{yourTurnInWords(turn, now?.set.id)}</p>
            ) : null}

            {now && sheet.abilities.move_on ? (
                <div className="mt-2.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className={primary} onClick={() => moveOn('next')}>
                            Next song →
                        </button>
                        <button type="button" className={ghost} onClick={() => moveOn('skip')}>
                            Skip
                        </button>
                    </div>
                    <button
                        type="button"
                        className="min-h-9 self-start text-sm font-semibold underline decoration-live-ink/50 underline-offset-4 focus-visible:outline-2 focus-visible:outline-live-ink"
                        onClick={() => moveOn('end-set')}
                    >
                        End {now.set.name} here
                    </button>
                </div>
            ) : null}

            {after ? (
                <p className="mt-1 text-[13px] opacity-85 lg:hidden">
                    Then <b className="font-semibold">{after.song.title}</b>
                    {after.set.id !== now?.set.id ? ` · ${after.set.name}` : ''}
                    {firstFree(after.song) ? ` · ${firstFree(after.song)}` : ''}
                </p>
            ) : null}

            {list.length > 1 && isLive ? (
                <ol aria-label="Coming up" className="mt-3 hidden border-t border-live-ink/25 pt-1 lg:block">
                    {list.slice(1, 6).map(({ set, song }) => (
                        <li key={song.id} className="flex min-h-10 items-center gap-3 border-b border-live-ink/10 text-[15px]">
                            <b className="font-semibold">{song.title}</b>
                            <span className={cn('ml-auto text-right text-[13px]', firstFree(song) ? 'text-desk-action' : 'opacity-75')}>
                                {set.name}
                                {firstFree(song) ? ` · ${firstFree(song)}` : ''}
                            </span>
                        </li>
                    ))}
                </ol>
            ) : null}

            {sheet.sets.length > 0 ? (
                <button
                    type="button"
                    aria-expanded={isShowingOrder}
                    aria-label="Running order"
                    onClick={() => setIsShowingOrder(!isShowingOrder)}
                    className="mt-2.5 flex min-h-10 w-full items-center justify-between border-t border-live-ink/25 pt-1 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-live-ink"
                >
                    <span>Running order</span>
                    <span>{isShowingOrder ? 'Hide ▴' : 'Show ▾'}</span>
                </button>
            ) : null}
            {isShowingOrder ? <RunningOrderList sheet={sheet} write={write} /> : null}
        </section>
    );
}

function rowNote(set: SheetSet, tonight: SetTonight): string {
    const played = set.songs.filter((song) => song.played_at !== null).length;
    const songs = `${set.songs.length} ${set.songs.length === 1 ? 'song' : 'songs'}`;

    switch (tonight.state) {
        case 'on_now':
            return `${set.owner.name} · on now${played > 0 ? ` · ${played} of ${set.songs.length} played` : ''}`;
        case 'played':
            return played > 0 ? `${set.owner.name} · ${played} played` : `${set.owner.name} · played`;
        case 'skipped':
            return 'Skipped tonight';
        default:
            return `${set.owner.name} · ${songs}`;
    }
}

type Write = (change: TonightWrite) => Promise<{ sheet: JamSheet; ticked: number[] } | null>;

/**
 * The running order, for everyone to see. The host and admins move sets with the arrows and tap
 * one for Put on now, Skip tonight and Mark as played, each with Undo. Nothing here moves sets
 * on the sheet.
 */
function RunningOrderList({ sheet, write }: { sheet: JamSheet; write: Write }) {
    const { offerUndo } = useUndo();
    const [openSetId, setOpenSetId] = useState<number | null>(null);
    const canArrange = sheet.abilities.arrange;
    const all = setsInRunningOrder(sheet);
    const active = all.filter(({ tonight }) => tonight.state === 'on_now' || tonight.state === 'to_come');
    const played = all.filter(({ tonight }) => tonight.state === 'played');
    const skipped = all.filter(({ tonight }) => tonight.state === 'skipped');
    const shown = [...active, ...played, ...skipped];
    const order = shown.map(({ set }) => set.id);
    const now = upcoming(sheet)[0];

    const move = (index: number, by: -1 | 1) => {
        const ids = active.map(({ set }) => set.id);
        const [moved] = ids.splice(index, 1);

        if (moved === undefined) {
            return;
        }

        ids.splice(index + by, 0, moved);
        const next = [...ids, ...played.map(({ set }) => set.id), ...skipped.map(({ set }) => set.id)];
        const name = active[index]?.set.name ?? 'The set';

        void write({ kind: 'order', setIds: next }).then((answer) => {
            const place = answer?.sheet.tonight?.sets.find((set) => set.set_id === moved)?.place;

            if (answer) {
                offerUndo({
                    message: place ? `${name} moved to ${ordinal(place)}` : `Moved ${name}`,
                    onUndo: () => void write({ kind: 'order', setIds: order }),
                });
            }
        });
    };

    const putOnNow = (set: SheetSet) => {
        setOpenSetId(null);
        void write({ kind: 'on-now', setId: set.id }).then((answer) => {
            if (answer) {
                offerUndo({
                    message: `${set.name} is on now`,
                    onUndo: () => {
                        void write({ kind: 'order', setIds: order });

                        if (now) {
                            void write({ kind: 'back', setSongId: now.song.id });
                        }
                    },
                });
            }
        });
    };

    const skipTonight = (set: SheetSet) => {
        setOpenSetId(null);
        void write({ kind: 'skip-set', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Skipped ${set.name} tonight`, onUndo: () => void write({ kind: 'bring-back', setId: set.id }) }),
        );
    };

    const markPlayed = (set: SheetSet) => {
        setOpenSetId(null);
        void write({ kind: 'set-played', setId: set.id }).then(
            (answer) =>
                answer &&
                offerUndo({
                    message: `${set.name} marked as played`,
                    onUndo: () => void write({ kind: 'set-not-played', setId: set.id, setSongIds: answer.ticked }),
                }),
        );
    };

    return (
        <ol aria-label="Running order" className="mt-1.5 flex flex-col gap-1.5">
            {shown.map(({ set, tonight }) => {
                const isActive = tonight.state === 'on_now' || tonight.state === 'to_come';
                const index = active.findIndex((row) => row.set.id === set.id);
                const isOpen = openSetId === set.id;
                const canTap = canArrange && isActive;
                const label = (
                    <span className="flex min-w-0 flex-col leading-tight">
                        <b className="font-semibold">{set.name}</b>
                        <span className="text-xs opacity-75">{rowNote(set, tonight)}</span>
                    </span>
                );

                return (
                    <li key={set.id} className="flex flex-col">
                        <div
                            className={cn(
                                'flex min-h-12 items-center gap-2 rounded-[3px] py-1 pr-1.5 pl-2.5 text-sm',
                                tonight.state === 'on_now' ? 'bg-live-ink/18' : 'bg-live-ink/8',
                                !isActive && 'opacity-60',
                                isOpen && 'outline-[1.5px] outline-live-ink/60',
                            )}
                        >
                            <span className="w-5 shrink-0 font-display text-[13px] font-bold opacity-70" aria-hidden="true">
                                {tonight.state === 'on_now' ? '▶' : tonight.state === 'played' ? '✓' : tonight.state === 'skipped' ? '–' : tonight.place}
                            </span>
                            {canTap ? (
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    aria-label={set.name}
                                    onClick={() => setOpenSetId(isOpen ? null : set.id)}
                                    className="flex min-h-11 min-w-0 flex-1 items-center text-left focus-visible:outline-2 focus-visible:outline-live-ink"
                                >
                                    {label}
                                </button>
                            ) : (
                                <span className="flex min-w-0 flex-1 items-center">{label}</span>
                            )}
                            {canArrange && tonight.state === 'to_come' ? (
                                <span className="ml-auto flex shrink-0 gap-1">
                                    {index > 0 && active[index - 1]?.tonight.state === 'to_come' ? (
                                        <button type="button" aria-label={`Move ${set.name} up`} className={arrow} onClick={() => move(index, -1)}>
                                            <ArrowUpIcon className="size-4" aria-hidden="true" />
                                        </button>
                                    ) : null}
                                    {index < active.length - 1 ? (
                                        <button type="button" aria-label={`Move ${set.name} down`} className={arrow} onClick={() => move(index, 1)}>
                                            <ArrowDownIcon className="size-4" aria-hidden="true" />
                                        </button>
                                    ) : null}
                                </span>
                            ) : null}
                            {canArrange && tonight.state === 'skipped' ? (
                                <button
                                    type="button"
                                    className={cn(small, 'ml-auto')}
                                    onClick={() =>
                                        void write({ kind: 'bring-back', setId: set.id }).then(
                                            (answer) =>
                                                answer &&
                                                offerUndo({
                                                    message: `Brought back ${set.name}`,
                                                    onUndo: () => void write({ kind: 'skip-set', setId: set.id }),
                                                }),
                                        )
                                    }
                                >
                                    Bring back
                                </button>
                            ) : null}
                        </div>
                        {isOpen ? (
                            <div role="group" aria-label={set.name} className="mt-1.5 flex flex-wrap gap-2 rounded-[3px] bg-live-ink/10 px-2.5 py-2">
                                {tonight.state === 'to_come' && sheet.status === 'in_session' && set.songs.some(isStillToCome) ? (
                                    <button type="button" className={small} onClick={() => putOnNow(set)}>
                                        Put on now
                                    </button>
                                ) : null}
                                <button type="button" className={small} onClick={() => skipTonight(set)}>
                                    Skip tonight
                                </button>
                                {sheet.status === 'in_session' ? (
                                    <button type="button" className={small} onClick={() => markPlayed(set)}>
                                        Mark as played
                                    </button>
                                ) : null}
                                <button type="button" className={small} onClick={() => setOpenSetId(null)}>
                                    Close
                                </button>
                            </div>
                        ) : null}
                    </li>
                );
            })}
        </ol>
    );
}
