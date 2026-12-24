import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, EllipsisHorizontalIcon } from '@heroicons/react/20/solid';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SongLinks } from '@/components/SongLinks';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import type { JamSheet, SheetSet, SheetSong } from './queries';
import {
    aimInWords,
    finishInWords,
    minutesInWords,
    readiness,
    timingsBySet,
    songStartsAt,
    type SetTiming,
    firstFree,
    isStillToCome,
    openParts,
    yourParts,
    ordinal,
    setsInRunningOrder,
    upcoming,
    whosOn,
    yourNextTurn,
    yourTurnInWords,
    type SetTonight,
} from './tonight';
import { useNotPlayedAfterAll, useTonight, type TonightWrite } from './tonightQueries';

const primary =
    'inline-flex min-h-11 items-center gap-1.5 rounded-[3px] bg-live-ink px-4 font-semibold text-live focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink disabled:opacity-60';
const ghost =
    'inline-flex min-h-11 items-center rounded-[3px] border border-live-ink/50 px-3.5 text-body font-semibold text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
const small =
    'inline-flex min-h-10 items-center rounded-[3px] border border-live-ink/45 px-3 text-body font-semibold text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
const arrow =
    'inline-grid size-10 place-items-center rounded-[3px] border border-live-ink/40 text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';

function Dot() {
    return <span className="size-2 rounded-full bg-emerald-400 ring-3 ring-emerald-400/25 motion-safe:animate-pulse" aria-hidden="true" />;
}

/** Everything the Now strip and the slim bar share: what's on, what's next, your turn and moving on. */
function useNight(sheet: JamSheet) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(sheet.id, tell);
    const write = (change: TonightWrite) => night.mutateAsync(change).catch(() => null);
    const isLive = sheet.status === 'in_session';
    const list = upcoming(sheet);
    // Nothing's on until a set is started (agreed 2026-12-24): then the first song in the list is still to come.
    const now = isLive && sheet.tonight?.now ? (list[0] ?? null) : null;
    const upFirst = isLive && !now ? (list[0]?.set ?? null) : null;
    const after = now ? list[1] : undefined;
    const nextTurn = isLive ? yourNextTurn(list) : null;
    const turn = nextTurn && !now ? { ...nextTurn, songsAway: nextTurn.songsAway + 1 } : nextTurn;
    // Agreed 2026-12-24: when your song is the next one, the Then line says so and the blue box goes.
    const isYoursNext = turn !== null && turn.songsAway === 1 && after !== undefined;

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

    const startSet = (set: SheetSet) =>
        void write({ kind: 'start-set', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `${set.name} is on`, onUndo: () => void write({ kind: 'clear-stage' }) }),
        );

    return { write, offerUndo, isLive, list, now, upFirst, after, turn, isYoursNext, moveOn, startSet };
}

const hiddenKey = 'backstage:now-strip-hidden';

/** How much of a phone's screen the pinned-open strip may take. */
const pinnedShare = 0.6;

function readHidden(): boolean {
    try {
        return window.localStorage.getItem(hiddenKey) === '1';
    } catch {
        return false;
    }
}

function saveHidden(isHidden: boolean) {
    try {
        if (isHidden) {
            window.localStorage.setItem(hiddenKey, '1');
        } else {
            window.localStorage.removeItem(hiddenKey);
        }
    } catch {
        // Private browsing or blocked storage: it just won't be remembered.
    }
}

/**
 * The sheet on the jam's day, with the Now strip. On a phone the full strip sits at the top of the
 * sheet and scrolls away with it; once it's off screen a one-line bar stays pinned instead, and
 * tapping that opens the full strip pinned until you scroll on. On a wide screen the strip is a
 * column beside the sheet. Hide shrinks it to the bar everywhere, remembered on this device.
 */
export function SheetWithNowStrip({ sheet, onGoToSet, children }: { sheet: JamSheet; onGoToSet: (setId: number) => void; children: ReactNode }) {
    const [isHidden, setIsHidden] = useState(readHidden);
    const [isPast, setIsPast] = useState(false);
    const [isOpened, setIsOpened] = useState(false);
    const [isShowingOrder, setIsShowingOrder] = useState(false);
    const fullRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const full = fullRef.current;

        if (isHidden || !full || typeof IntersectionObserver === 'undefined') {
            setIsPast(false);

            return;
        }

        const observer = new IntersectionObserver(([entry]) => {
            const past = entry !== undefined && !entry.isIntersecting && entry.boundingClientRect.top < 0;
            setIsPast(past);

            if (!past) {
                setIsOpened(false);
            }
        });
        observer.observe(full);

        return () => observer.disconnect();
    }, [isHidden]);

    useEffect(() => {
        if (!isOpened || isShowingOrder) {
            return;
        }

        const openedAt = window.scrollY;
        const shrink = () => Math.abs(window.scrollY - openedAt) > 48 && setIsOpened(false);
        window.addEventListener('scroll', shrink, { passive: true });

        return () => window.removeEventListener('scroll', shrink);
    }, [isOpened, isShowingOrder]);

    const hide = (hidden: boolean) => {
        saveHidden(hidden);
        setIsHidden(hidden);
    };

    const open = () => {
        hide(false);
        setIsOpened(true);
    };

    // From the running order. On a phone the strip stays pinned open with the order showing, so you
    // can jump again, and the set lands just below it; on a wide screen the strip is beside the sheet.
    const goToSet = (setId: number) => {
        onGoToSet(setId);
        const isPhone = typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 64rem)').matches;

        if (isPhone) {
            setIsOpened(true);
        }

        requestAnimationFrame(() => {
            const target = document.getElementById(`set-${setId}`);

            if (!target) {
                return;
            }

            if (!isPhone) {
                target.scrollIntoView?.({ block: 'start' });

                return;
            }

            const stripHeight = Math.min(fullRef.current?.offsetHeight ?? 0, window.innerHeight * pinnedShare);
            window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - stripHeight - 24 });
        });
    };

    if (isHidden) {
        return (
            <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4">
                <div className="sticky top-2 z-20 lg:top-4">
                    <SlimNowBar sheet={sheet} onOpen={open} />
                </div>
                {children}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
            <div ref={fullRef} inert={isPast && isOpened} className="rounded-[4px] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
                <NowStrip
                    sheet={sheet}
                    onHide={() => hide(true)}
                    isShowingOrder={isShowingOrder}
                    onShowingOrderChange={setIsShowingOrder}
                    onGoToSet={goToSet}
                />
            </div>
            {isPast ? (
                // Takes no room on the page, so the sheet doesn't jump when it appears.
                <div className="sticky top-2 z-20 -mb-4 h-0 lg:hidden">
                    {isOpened ? (
                        // At most 60% of the screen, so a set you jump to shows below it.
                        <div className="max-h-[60dvh] overflow-y-auto rounded-[4px]">
                            <NowStrip
                                sheet={sheet}
                                onHide={() => setIsOpened(false)}
                                isShowingOrder={isShowingOrder}
                                onShowingOrderChange={setIsShowingOrder}
                                onGoToSet={goToSet}
                            />
                        </div>
                    ) : (
                        <SlimNowBar sheet={sheet} onOpen={() => setIsOpened(true)} />
                    )}
                </div>
            ) : null}
            {children}
            {/* Room to scroll the last sets clear of the pinned strip. */}
            {isOpened ? <div aria-hidden="true" className="h-[60dvh] lg:hidden" /> : null}
        </div>
    );
}

/** "You: in 2" */
function yourTurnShort(songsAway: number): string {
    return songsAway === 0 ? 'You: now' : songsAway === 1 ? 'You: next' : `You: in ${songsAway}`;
}

/** The Now strip shrunk to one line: what's on, Next → for whoever can move it on, and ▾ to open it. */
function SlimNowBar({ sheet, onOpen }: { sheet: JamSheet; onOpen: () => void }) {
    const { isLive, now, upFirst, turn, moveOn, startSet } = useNight(sheet);
    const canMoveOn = now !== null && sheet.abilities.move_on;
    const title = now
        ? now.song.title
        : upFirst
          ? 'Nothing on'
          : isLive
            ? "That's everything on the sheet"
            : `Goes live at ${sheet.tonight?.goes_live_at ?? ''}`;
    const note = now ? `Now · ${now.set.name}` : upFirst ? `Up next · ${upFirst.name}` : isLive ? 'Now' : 'Tonight';

    return (
        <section
            aria-label="Now bar"
            className="flex min-h-13 items-center gap-2.5 rounded-[4px] bg-live py-1.5 pr-1.5 pl-3 text-live-ink shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)]"
        >
            <Dot />
            {/* Tapping the words opens the strip too; the ▾ button is the keyboard way in. */}
            <div className="flex min-w-0 flex-1 cursor-pointer flex-col leading-tight" onClick={onOpen}>
                <b className="truncate text-heading">{title}</b>
                <span className="truncate text-detail opacity-80">{note}</span>
            </div>
            {canMoveOn ? (
                <button type="button" className={cn(primary, 'min-h-10 shrink-0 px-3 text-body')} onClick={() => moveOn('next')}>
                    Next →
                </button>
            ) : upFirst && sheet.abilities.move_on ? (
                <button type="button" className={cn(primary, 'min-h-10 shrink-0 px-3 text-body')} onClick={() => startSet(upFirst)}>
                    Start →
                </button>
            ) : turn ? (
                <span className="shrink-0 rounded-[3px] bg-you-soft px-1.5 py-0.5 text-tag text-you-ink">{yourTurnShort(turn.songsAway)}</span>
            ) : null}
            <button
                type="button"
                aria-label="Show the Now strip"
                onClick={onOpen}
                className="inline-grid size-10 shrink-0 place-items-center rounded-[3px] font-semibold focus-visible:outline-2 focus-visible:outline-live-ink"
            >
                ▾
            </button>
        </section>
    );
}

/**
 * The Now strip on the jam's day. Before it goes live: when it will, and Start now for the host.
 * While it's on: the song on now and who's on it, when you're up, Next song, Skip and ending the
 * set for whoever's on stage, and the running order for everyone. On a wide screen it's a column
 * beside the sheet, with the next few songs.
 */
export function NowStrip({
    sheet,
    onHide,
    isShowingOrder,
    onShowingOrderChange,
    onGoToSet,
}: {
    sheet: JamSheet;
    onHide?: () => void;
    isShowingOrder: boolean;
    onShowingOrderChange: (isShowing: boolean) => void;
    onGoToSet?: (setId: number) => void;
}) {
    const { write, offerUndo, isLive, list, now, upFirst, after, turn, isYoursNext, moveOn, startSet } = useNight(sheet);
    const tonight = sheet.tonight;

    if (tonight === null) {
        return null;
    }

    const showOrder = onShowingOrderChange;

    const hideButton = onHide ? (
        <button
            type="button"
            aria-label="Hide the Now strip"
            onClick={onHide}
            className="-my-1 ml-auto min-h-9 shrink-0 px-1 text-detail font-semibold opacity-90 focus-visible:outline-2 focus-visible:outline-live-ink"
        >
            Hide ▴
        </button>
    ) : null;

    return (
        <section
            aria-label={isLive ? 'Now' : 'Tonight'}
            className="rounded-[4px] bg-live px-4 pt-2.5 pb-3 text-live-ink shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]"
        >
            {isLive ? (
                now ? (
                    <>
                        <p className="flex items-center gap-1.5 text-tag opacity-85">
                            <Dot />
                            Now · {now.set.name}
                            {hideButton}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-title">
                            {now.song.title}
                            <span className="font-sans text-body font-normal opacity-80">{now.song.artist}</span>
                        </p>
                        {now.song.slots.length > 0 ? <WhosOn song={now.song} /> : null}
                        <div className="mt-2.5">
                            <SongLinks song={now.song} tone="live" />
                        </div>
                    </>
                ) : upFirst ? (
                    <EmptyStage sheet={sheet} set={upFirst} hideButton={hideButton} onStart={() => startSet(upFirst)} />
                ) : (
                    <p className="flex items-center gap-1.5 py-1 text-body font-semibold">
                        <Dot />
                        That's everything on the sheet.
                        {hideButton}
                    </p>
                )
            ) : (
                <div className="flex flex-col gap-2 py-1">
                    <p className="flex items-center gap-1.5 text-body font-semibold">
                        Tonight · goes live at {tonight.goes_live_at} by itself
                        {hideButton}
                    </p>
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

            {turn && !isYoursNext ? (
                <p className="mt-2.5 rounded-[3px] bg-you-soft px-2.5 py-2 text-body font-semibold text-you-ink">
                    {yourTurnInWords(turn, now?.set.id)}
                    {turn.songsAway > 0 && songStartsAt(sheet, turn.song.id) ? (
                        <span className="font-normal"> · about {songStartsAt(sheet, turn.song.id)}</span>
                    ) : null}
                </p>
            ) : null}

            {now && sheet.abilities.move_on ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button type="button" className={primary} onClick={() => moveOn('next')}>
                        Next song →
                    </button>
                    <button type="button" className={ghost} onClick={() => moveOn('skip')}>
                        Skip
                    </button>
                    <button type="button" className={ghost} onClick={() => moveOn('end-set')}>
                        End set
                    </button>
                </div>
            ) : null}

            {after ? (
                <p className="mt-1 text-detail opacity-85 lg:hidden">
                    Then <b className="font-semibold">{after.song.title}</b>
                    {after.set.id !== now?.set.id ? ` · ${after.set.name}` : ''}
                    <WhatsInItForYou song={after.song} />
                </p>
            ) : null}

            {list.length > 1 && isLive ? (
                <ol aria-label="Coming up" className="mt-3 hidden border-t border-live-ink/25 pt-1 lg:block">
                    {list.slice(1, 6).map(({ set, song }) => (
                        <li key={song.id} className="flex min-h-10 items-center gap-3 border-b border-live-ink/10 text-body">
                            <b className="font-semibold">{song.title}</b>
                            <span className="ml-auto text-right text-detail">
                                <span className="opacity-75">{set.name}</span>
                                <WhatsInItForYou song={song} />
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
                    onClick={() => showOrder(!isShowingOrder)}
                    className="mt-2.5 flex min-h-10 w-full items-center justify-between border-t border-live-ink/25 pt-1 text-detail font-semibold focus-visible:outline-2 focus-visible:outline-live-ink"
                >
                    <span>
                        Running order
                        {sheet.timings && sheet.timings.sets.length > 0 ? <span className="font-normal opacity-75"> · times are estimates</span> : null}
                    </span>
                    <ChevronDownIcon
                        className={cn('size-5 flex-none opacity-85 transition-transform motion-reduce:transition-none', isShowingOrder && 'rotate-180')}
                        aria-hidden="true"
                    />
                </button>
            ) : null}
            {isShowingOrder ? <RunningOrderList sheet={sheet} write={write} onGoToSet={onGoToSet} /> : null}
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
 * The running order, for everyone to see. Tapping a set takes you to it on the sheet. The host
 * and admins move sets with the arrows, and ⋯ gives Aim at, Put on now, Skip tonight and Mark as
 * played (Not played after all on a played set), each with Undo. Nothing here moves sets on the sheet.
 *
 * Each set still to come shows its estimated start and length, whether its people are here and how
 * far it is off its aim, and the foot says when it all finishes against the jam's end (agreed
 * 2026-12-24, mock-up https://claude.ai/artifact/GkwBSewUt8wiMoF7qqgD9G). Never promised: they move as
 * the night does.
 */
function RunningOrderList({ sheet, write, onGoToSet }: { sheet: JamSheet; write: Write; onGoToSet?: (setId: number) => void }) {
    const { offerUndo } = useUndo();
    const notPlayedAfterAll = useNotPlayedAfterAll(sheet.id);
    const [openSetId, setOpenSetId] = useState<number | null>(null);
    const canArrange = sheet.abilities.arrange;
    const canAim = sheet.abilities.aim;
    const timings = timingsBySet(sheet);
    const finish = sheet.timings ? finishInWords(sheet.timings) : null;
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

    const aim = (set: SheetSet, aimedAt: string | null) => {
        const before = set.aimed_at;
        setOpenSetId(null);
        void write({ kind: 'aim', setId: set.id, aimedAt }).then(
            (answer) =>
                answer &&
                offerUndo({
                    message: aimedAt ? `Aimed ${set.name} at ${aimedAt}` : `Stopped aiming ${set.name}`,
                    onUndo: () => void write({ kind: 'aim', setId: set.id, aimedAt: before }),
                }),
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
        <>
            <ol aria-label="Running order" className="mt-1.5 flex flex-col gap-1.5">
                {shown.map(({ set, tonight }) => {
                    const isActive = tonight.state === 'on_now' || tonight.state === 'to_come';
                    const index = active.findIndex((row) => row.set.id === set.id);
                    const isOpen = openSetId === set.id;
                    const hasOptions = (isActive && (canArrange || canAim)) || (canArrange && tonight.state === 'played' && set.abilities.reset_played);
                    const timing = isActive ? timings.get(set.id) : undefined;
                    const label = (
                        <span className="flex min-w-0 flex-col leading-tight">
                            <b className="font-semibold">{set.name}</b>
                            {timing && tonight.state === 'to_come' ? (
                                <TimingNote set={set} timing={timing} showsChanges={canArrange || canAim} />
                            ) : (
                                <span className="text-detail opacity-75">
                                    {rowNote(set, tonight)}
                                    {timing && tonight.state === 'on_now' ? ` · ${minutesInWords(timing.minutes)} left` : null}
                                </span>
                            )}
                        </span>
                    );

                    return (
                        <li key={set.id} className="flex flex-col">
                            <div
                                className={cn(
                                    'flex min-h-12 items-center gap-2 rounded-[3px] py-1 pr-1.5 pl-2.5 text-body',
                                    tonight.state === 'on_now' ? 'bg-live-ink/18' : 'bg-live-ink/8',
                                    !isActive && 'opacity-60',
                                    isOpen && 'outline-[1.5px] outline-live-ink/60',
                                )}
                            >
                                {timing ? (
                                    <TimeCell timing={timing} isOnNow={tonight.state === 'on_now'} />
                                ) : (
                                    <span className="w-5 shrink-0 font-display text-detail font-bold opacity-70" aria-hidden="true">
                                        {tonight.state === 'on_now'
                                            ? '▶'
                                            : tonight.state === 'played'
                                              ? '✓'
                                              : tonight.state === 'skipped'
                                                ? '–'
                                                : tonight.place}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    aria-label={`Go to ${set.name}`}
                                    onClick={() => onGoToSet?.(set.id)}
                                    className="flex min-h-11 min-w-0 flex-1 items-center text-left focus-visible:outline-2 focus-visible:outline-live-ink"
                                >
                                    {label}
                                </button>
                                {hasOptions ? (
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        aria-label={`${set.name} options`}
                                        onClick={() => setOpenSetId(isOpen ? null : set.id)}
                                        className={arrow}
                                    >
                                        <EllipsisHorizontalIcon className="size-4" aria-hidden="true" />
                                    </button>
                                ) : null}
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
                                    {canAim && isActive ? (
                                        <AimAt set={set} suggested={timing?.starts_at ?? null} onAim={(aimedAt) => aim(set, aimedAt)} />
                                    ) : null}
                                    {tonight.state === 'played' ? (
                                        <button
                                            type="button"
                                            className={small}
                                            onClick={() => {
                                                setOpenSetId(null);
                                                notPlayedAfterAll(set);
                                            }}
                                        >
                                            Not played after all
                                        </button>
                                    ) : null}
                                    {canArrange && tonight.state === 'to_come' && sheet.status === 'in_session' && set.songs.some(isStillToCome) ? (
                                        <button type="button" className={small} onClick={() => putOnNow(set)}>
                                            Put on now
                                        </button>
                                    ) : null}
                                    {canArrange && isActive ? (
                                        <button type="button" className={small} onClick={() => skipTonight(set)}>
                                            Skip tonight
                                        </button>
                                    ) : null}
                                    {canArrange && isActive && sheet.status === 'in_session' ? (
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
            {finish ? (
                <div className="mt-2 border-t border-live-ink/25 pt-2 text-detail">
                    <p className="flex justify-between gap-3 font-semibold">
                        <span>{finish.finishes}</span>
                        {finish.spare ? <span className={finish.isOver ? 'text-desk-action' : 'opacity-85'}>{finish.spare}</span> : null}
                    </p>
                    {finish.isOver && canArrange ? (
                        <p className="mt-1 opacity-80">
                            Skip a set or a few songs to finish by {sheet.end_time?.startsWith('00:00') ? 'midnight' : sheet.end_time}.
                        </p>
                    ) : null}
                </div>
            ) : null}
        </>
    );
}

/** A set's estimated start ("21:15") over its length ("25 min"); "Now" on the set on now; "–" when it won't be played. */
function TimeCell({ timing, isOnNow }: { timing: SetTiming; isOnNow: boolean }) {
    return (
        <span className="w-12 shrink-0 leading-tight tabular-nums">
            <b className="block font-semibold">{isOnNow ? 'Now' : (timing.starts_at ?? '–')}</b>
            {!isOnNow && timing.starts_at !== null ? <span className="block text-detail opacity-75">{minutesInWords(timing.minutes)}</span> : null}
        </span>
    );
}

/**
 * Under a set still to come: who runs it, whether its people are here (green when they all are,
 * amber when not), how far it is off its aim, and for the host and admins its lineup changes.
 */
function TimingNote({ set, timing, showsChanges }: { set: SheetSet; timing: SetTiming; showsChanges: boolean }) {
    const ready = readiness(set, timing);
    const aimed = aimInWords(timing);
    const changes = showsChanges && timing.lineup_changes > 0 ? `${timing.lineup_changes} lineup ${timing.lineup_changes === 1 ? 'change' : 'changes'}` : null;

    return (
        <span className="text-detail">
            {timing.is_owner_present ? <span className="opacity-75">{set.owner.name}</span> : null}
            {ready ? (
                <>
                    {timing.is_owner_present ? <span className="opacity-75"> · </span> : null}
                    <span className={cn('font-semibold', ready.isReady ? 'text-emerald-300' : 'text-desk-action')}>{ready.words}</span>
                </>
            ) : null}
            {aimed ? <span className="text-desk-action"> · {aimed}</span> : null}
            {changes ? <span className="opacity-75"> · {changes}</span> : null}
        </span>
    );
}

/** "Aim at [21:15] Save", and Stop aiming once it's aimed: the host and admins, in a set's ⋯. */
function AimAt({ set, suggested, onAim }: { set: SheetSet; suggested: string | null; onAim: (aimedAt: string | null) => void }) {
    const [time, setTime] = useState(set.aimed_at ?? suggested ?? '');

    return (
        <form
            className="flex w-full flex-wrap items-center gap-2"
            onSubmit={(event) => {
                event.preventDefault();
                if (time !== '') {
                    onAim(time);
                }
            }}
        >
            <label className="flex items-center gap-2 text-body font-semibold">
                Aim at
                <input
                    type="time"
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className="min-h-10 rounded-[3px] border border-live-ink/45 bg-transparent px-2 text-body text-live-ink [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-live-ink"
                />
            </label>
            <button type="submit" className={small} disabled={time === '' || time === set.aimed_at}>
                Save
            </button>
            {set.aimed_at !== null ? (
                <button type="button" className={small} onClick={() => onAim(null)}>
                    Stop aiming
                </button>
            ) : null}
        </form>
    );
}

/**
 * Nothing on stage (agreed 2026-12-24, mock-up https://claude.ai/artifact/TaBKTssy8u6qAnz9Qg55Vz): the
 * night starts empty and each set ending clears the stage. It says what's up next; the host and
 * admins see how long it is and whether its people are here, and start it.
 */
function EmptyStage({ sheet, set, hideButton, onStart }: { sheet: JamSheet; set: SheetSet; hideButton: ReactNode; onStart: () => void }) {
    const timing = timingsBySet(sheet).get(set.id);
    const lastPlayed = setsInRunningOrder(sheet)
        .filter(({ tonight }) => tonight.state === 'played')
        .at(-1)?.set;
    const canStart = sheet.abilities.move_on;
    const ready = canStart && timing ? readiness(set, timing) : null;
    const songs = set.songs.filter(isStillToCome).length;
    const details = canStart
        ? [set.owner.name, `${songs} ${songs === 1 ? 'song' : 'songs'}`, timing && timing.minutes > 0 ? `about ${minutesInWords(timing.minutes)}` : null]
        : [set.owner.name, timing?.starts_at ? `about ${timing.starts_at}` : null];

    return (
        <>
            <p className="flex items-center gap-1.5 text-tag opacity-85">
                <span className="size-2 rounded-full border-2 border-live-ink/60" aria-hidden="true" />
                {lastPlayed ? `Nothing on · ${lastPlayed.name} played` : 'Nothing on yet'}
                {hideButton}
            </p>
            <p className="mt-2 text-detail opacity-75">{lastPlayed ? 'Up next' : 'Up first'}</p>
            <p className="text-title">{set.name}</p>
            <p className="mt-0.5 text-detail font-semibold opacity-90">
                {details.filter(Boolean).join(' · ')}
                {ready ? (
                    <>
                        {' · '}
                        <span className={ready.isReady ? 'text-emerald-300' : 'text-desk-action'}>{ready.words}</span>
                    </>
                ) : null}
            </p>
            {canStart ? (
                <button type="button" className={cn(primary, 'mt-2.5')} onClick={onStart}>
                    Start {set.name} →
                </button>
            ) : null}
        </>
    );
}

/** "Jo on drums · 4 open parts": who's on the song on now, then a count of open parts in amber. */
function WhosOn({ song }: { song: SheetSong }) {
    const names = whosOn(song);
    const open = openParts(song);

    return (
        <p className="mt-1 text-body opacity-90">
            {names}
            {names !== '' && open !== null ? ' · ' : null}
            {open !== null ? <span className="font-semibold text-desk-action">{open}</span> : null}
        </p>
    );
}

/**
 * After a song still to come: " · you're on rhythm guitar" in blue when you're on it, whatever you're
 * on now (2026-12-24), otherwise its first open part in amber.
 */
function WhatsInItForYou({ song }: { song: SheetSong }) {
    const yours = yourParts(song);
    const open = firstFree(song);

    if (yours !== null) {
        return (
            <>
                {' · '}
                <span className="font-semibold text-sky-300">you're on {yours}</span>
            </>
        );
    }

    return open === null ? null : (
        <>
            {' · '}
            <span className="font-semibold text-desk-action">{open}</span>
        </>
    );
}
