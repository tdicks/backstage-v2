import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { filledButton } from '@/components/buttons';
import { FiveMinuteTime, roundToFiveMinutes } from '@/components/FiveMinuteTime';
import { SongLinks } from '@/components/SongLinks';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import type { JamSheet, SheetSet, SheetSong } from './queries';
import {
    freeJamName,
    freeJamSince,
    finishInWords,
    minutesInWords,
    readiness,
    timingsBySet,
    setDetail,
    setStatus,
    seesEstimates,
    songStartsAt,
    type SetTiming,
    firstFree,
    isStillToCome,
    openParts,
    yourParts,
    ordinal,
    setsInRunningOrder,
    upcoming,
    whatsInItForYouOnSet,
    whosOn,
    yourNextTurn,
    yourTurnInWords,
    type SetTonight,
} from './tonight';
import { setStripShowing } from '@/lib/liveCorner';
import { useSlideIntoPlace } from '@/lib/motion';
import { useOpenRunningOrder } from './LiveView';
import { useNotPlayedAfterAll, useTonight, type TonightWrite } from './tonightQueries';

// On the navy live surfaces (agreed 2026-12-24): one filled amber button, as everywhere, and the
// other controls as plain underlined words.
export const primary = cn(filledButton, 'gap-1.5');
const ghost =
    'inline-flex min-h-11 items-center px-2 text-body font-semibold text-live-ink underline decoration-live-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
const small =
    'inline-flex min-h-10 items-center px-1 text-body font-semibold text-live-ink underline decoration-live-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink disabled:no-underline disabled:opacity-45';
const arrow =
    'inline-grid size-10 place-items-center rounded-[3px] border border-live-ink/40 text-live-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';

function Dot() {
    // The on-air dot: red, holding still (agreed 2026-12-24).
    return <span className="size-2 rounded-full bg-on-air ring-3 ring-on-air/25" aria-hidden="true" />;
}

/** Everything the Now strip and the slim bar share: what's on, what's next, your turn and moving on. */
export function useNight(sheet: JamSheet) {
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

    // On a set's last song, Next song is End set (agreed 2026-12-25): it's ticked off as played and the set ends.
    const isLastSongOfSet = now !== null && now.set.songs.filter(isStillToCome).length <= 1;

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
                kind === 'next' && isLastSongOfSet
                    ? `Ended ${now.set.name}${then}`
                    : kind === 'next'
                      ? `${now.song.title} played${then}`
                      : kind === 'skip'
                        ? `Skipped ${now.song.title}${then}`
                        : `Ended ${now.set.name}${then}`;

            offerUndo({ message, onUndo: () => void write({ kind: 'back', setSongId: now.song.id }) });
        });
    };

    const freeJam = isLive && !now ? (sheet.tonight?.free_jam ?? null) : null;
    // Undo puts a free jam back as it was: same name, same start time.
    const putBack = (was: NonNullable<typeof freeJam>) => write({ kind: 'free-jam', name: was.name, since: was.since });

    const startSet = (set: SheetSet) => {
        const was = freeJam;

        void write({ kind: 'start-set', setId: set.id }).then(
            (answer) =>
                answer &&
                offerUndo({
                    message: `${set.name} is on`,
                    onUndo: () => void write({ kind: 'clear-stage' }).then((cleared) => (cleared && was ? putBack(was) : null)),
                }),
        );
    };

    const startFreeJam = () =>
        void write({ kind: 'free-jam' }).then(
            (answer) => answer && offerUndo({ message: 'Free jam is on', onUndo: () => void write({ kind: 'clear-stage' }) }),
        );

    const endFreeJam = () => {
        const was = freeJam;

        if (!was) {
            return;
        }

        void write({ kind: 'clear-stage' }).then((answer) => answer && offerUndo({ message: `Ended ${freeJamName(was)}`, onUndo: () => void putBack(was) }));
    };

    const nameFreeJam = (name: string | null) => {
        const was = freeJam?.name ?? null;

        void write({ kind: 'name-free-jam', name }).then(
            (answer) =>
                answer &&
                offerUndo({ message: name ? `Named it ${name}` : 'Back to Free jam', onUndo: () => void write({ kind: 'name-free-jam', name: was }) }),
        );
    };

    return {
        write,
        offerUndo,
        isLive,
        list,
        now,
        isLastSongOfSet,
        upFirst,
        after,
        turn,
        isYoursNext,
        moveOn,
        startSet,
        freeJam,
        startFreeJam,
        endFreeJam,
        nameFreeJam,
    };
}

/** Asks the jam's sheet to show a set; cancelled (handled) by the sheet that has it. */
export const goToSetEvent = 'backstage:go-to-set';

/**
 * The sheet on the jam's day, with the Now strip at the top (on a wide screen, a column beside
 * the sheet). It scrolls away with the sheet: the Live pill keeps what's on in view on every page
 * (the slim pinned bar went 2026-12-24).
 */
export function SheetWithNowStrip({ sheet, onGoToSet, children }: { sheet: JamSheet; onGoToSet: (setId: number) => void; children: ReactNode }) {
    const stripRef = useRef<HTMLDivElement>(null);
    const [isOnScreen, setIsOnScreen] = useState(true);

    // The Live circle steps aside while the strip is on screen, and comes back once it scrolls away.
    useEffect(() => {
        const strip = stripRef.current;

        if (!strip || typeof IntersectionObserver === 'undefined') {
            return;
        }

        const observer = new IntersectionObserver(([entry]) => setIsOnScreen(entry?.isIntersecting ?? true));
        observer.observe(strip);

        return () => observer.disconnect();
    }, []);

    useEffect(() => setStripShowing(isOnScreen), [isOnScreen]);

    // From the full-screen running order (LiveView): unfold the set and bring it into view.
    useEffect(() => {
        const onGo = (event: Event) => {
            const { jamId, setId } = (event as CustomEvent<{ jamId: number; setId: number }>).detail;

            if (jamId !== sheet.id) {
                return;
            }

            event.preventDefault();
            onGoToSet(setId);
            // Sets keep room above them for the pinned bar (scroll-mt).
            requestAnimationFrame(() => document.getElementById(`set-${setId}`)?.scrollIntoView?.({ block: 'start' }));
        };
        window.addEventListener(goToSetEvent, onGo);

        return () => window.removeEventListener(goToSetEvent, onGo);
    }, [sheet.id, onGoToSet]);

    return (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
            <div ref={stripRef} className="rounded-[4px] lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
                <NowStrip sheet={sheet} />
            </div>
            {children}
        </div>
    );
}

/** "You: in 2" */
export function yourTurnShort(songsAway: number): string {
    return songsAway === 0 ? 'You: now' : songsAway === 1 ? 'You: next' : `You: in ${songsAway}`;
}

/**
 * The Now strip on the jam's day. Before it goes live: when it will, and Start now for the host.
 * While it's on: the song on now and who's on it, when you're up, Next song, Skip and ending the
 * set for whoever's on stage, and the way into the full-screen running order for everyone. On a
 * wide screen it's a column beside the sheet, with the next few songs. Inside the full-screen view
 * (`isInView`) it has the running order under it instead, and no Hide.
 */
export function NowStrip({ sheet, isInView = false }: { sheet: JamSheet; isInView?: boolean }) {
    const {
        write,
        offerUndo,
        isLive,
        list,
        now,
        isLastSongOfSet,
        upFirst,
        after,
        turn,
        isYoursNext,
        moveOn,
        startSet,
        freeJam,
        startFreeJam,
        endFreeJam,
        nameFreeJam,
    } = useNight(sheet);
    const tonight = sheet.tonight;
    const openRunningOrder = useOpenRunningOrder();

    if (tonight === null) {
        return null;
    }

    return (
        <section
            aria-label={isLive ? 'Now' : 'Tonight'}
            data-theme="night"
            className={cn('rounded-[4px] bg-live px-4 pt-2.5 pb-3 text-live-ink', !isInView && 'shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]')}
        >
            {isLive ? (
                now ? (
                    <>
                        <OpensTheView isOn={!isInView && sheet.sets.length > 0} onOpen={() => openRunningOrder(sheet.id)}>
                            <p className="flex items-center gap-1.5 text-tag opacity-85">
                                <Dot />
                                Now · {now.set.name}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-title">
                                {now.song.title}
                                <span className="font-sans text-body font-normal opacity-80">{now.song.artist}</span>
                            </p>
                            {now.song.slots.length > 0 ? <WhosOn song={now.song} /> : null}
                        </OpensTheView>
                        <div className="mt-2.5">
                            <SongLinks song={now.song} tone="live" />
                        </div>
                    </>
                ) : freeJam ? (
                    <FreeJam
                        freeJam={freeJam}
                        upFirst={sheet.abilities.move_on ? upFirst : null}
                        canRun={sheet.abilities.move_on}
                        opensTheView={!isInView && sheet.sets.length > 0}
                        onOpen={() => openRunningOrder(sheet.id)}
                        onStart={startSet}
                        onName={nameFreeJam}
                        onEnd={endFreeJam}
                    />
                ) : upFirst ? (
                    <EmptyStage sheet={sheet} set={upFirst} onStart={() => startSet(upFirst)} onFreeJam={startFreeJam} />
                ) : (
                    <>
                        <p className="flex items-center gap-1.5 py-1 text-body font-semibold">
                            <Dot />
                            That's everything on the sheet.
                        </p>
                        {sheet.abilities.move_on ? (
                            <button type="button" className={cn(ghost, 'mt-1.5')} onClick={startFreeJam}>
                                Free jam
                            </button>
                        ) : null}
                    </>
                )
            ) : (
                <div className="flex flex-col gap-2 py-1">
                    <p className="flex items-center gap-1.5 text-body font-semibold">Tonight · goes live at {tonight.goes_live_at} by itself</p>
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
                    {turn.songsAway > 0 && seesEstimates(sheet) && songStartsAt(sheet, turn.song.id) ? (
                        <span className="font-normal"> · about {songStartsAt(sheet, turn.song.id)}</span>
                    ) : null}
                </p>
            ) : null}

            {now && sheet.abilities.move_on ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button type="button" className={primary} onClick={() => moveOn('next')}>
                        {isLastSongOfSet ? 'End set' : 'Next song →'}
                    </button>
                    <button type="button" className={ghost} onClick={() => moveOn('skip')}>
                        Skip
                    </button>
                    {isLastSongOfSet ? null : (
                        <button type="button" className={ghost} onClick={() => moveOn('end-set')}>
                            End set
                        </button>
                    )}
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

            {sheet.sets.length > 0 && !isInView ? (
                <button
                    type="button"
                    aria-label="Running order"
                    onClick={() => openRunningOrder(sheet.id)}
                    className="mt-2.5 flex min-h-10 w-full items-center justify-between border-t border-live-ink/25 pt-1 text-detail font-semibold focus-visible:outline-2 focus-visible:outline-live-ink"
                >
                    <span>
                        Running order
                        {sheet.timings && sheet.timings.sets.length > 0 ? <span className="font-normal opacity-75"> · times are estimates</span> : null}
                    </span>
                    <ChevronRightIcon className="size-5 flex-none opacity-85" aria-hidden="true" />
                </button>
            ) : null}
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

/**
 * The running order, for everyone to see. Tapping a set unfolds everything about it (agreed 2026-12-24,
 * mock-up https://claude.ai/artifact/LQk15jnQx81qyrw3CVjcWx): for the host and admins, Aim at, Put on
 * now, Skip tonight and Mark as played (Not played after all, Bring back), each with Undo; who's on
 * its songs with Lyrics, Tab and Play; and "Go to" to see it on the sheet. The host and admins move
 * sets with the arrows. Nothing here moves sets on the sheet.
 *
 * Each set still to come shows its estimated start and length, whether its people are here and how
 * far it is off its aim, and the foot says when it all finishes against the jam's end (agreed
 * 2026-12-24, mock-up https://claude.ai/artifact/GkwBSewUt8wiMoF7qqgD9G). Never promised: they move as
 * the night does.
 */
export function RunningOrderList({ sheet, onGoToSet }: { sheet: JamSheet; onGoToSet?: (setId: number) => void }) {
    const { write } = useNight(sheet);
    const { offerUndo } = useUndo();
    const notPlayedAfterAll = useNotPlayedAfterAll(sheet.id);
    // One set unfolded at a time: the host's controls, who's on its songs and Go to (agreed 2026-12-24).
    const [unfoldedSetId, setUnfoldedSetId] = useState<number | null>(null);
    const [isReordering, setIsReordering] = useState(false);
    const canArrange = sheet.abilities.arrange;
    const canAim = sheet.abilities.aim;
    const timings = timingsBySet(sheet);
    // Estimated times are for the host and admins; members see places and aimed times.
    const showsTimes = seesEstimates(sheet);
    const finish = sheet.timings && showsTimes ? finishInWords(sheet.timings) : null;
    const all = setsInRunningOrder(sheet);
    const active = all.filter(({ tonight }) => tonight.state === 'on_now' || tonight.state === 'to_come');
    const played = all.filter(({ tonight }) => tonight.state === 'played');
    const skipped = all.filter(({ tonight }) => tonight.state === 'skipped');
    const shown = [...active, ...played, ...skipped];
    const order = shown.map(({ set }) => set.id);
    const now = upcoming(sheet)[0];
    // Sets slide to their new places, and the one moved glows (agreed 2026-12-24).
    const [lastMovedId, setLastMovedId] = useState<number | null>(null);
    const slideRef = useSlideIntoPlace(order, lastMovedId);

    const move = (index: number, by: -1 | 1) => {
        const ids = active.map(({ set }) => set.id);
        const [moved] = ids.splice(index, 1);

        if (moved === undefined) {
            return;
        }

        setLastMovedId(moved);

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
        setUnfoldedSetId(null);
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
        setUnfoldedSetId(null);
        void write({ kind: 'skip-set', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Skipped ${set.name} tonight`, onUndo: () => void write({ kind: 'bring-back', setId: set.id }) }),
        );
    };

    const aim = (set: SheetSet, aimedAt: string | null) => {
        const before = set.aimed_at;
        setUnfoldedSetId(null);
        void write({ kind: 'aim', setId: set.id, aimedAt }).then(
            (answer) =>
                answer &&
                offerUndo({
                    message: aimedAt ? `Aimed ${set.name} at ${aimedAt}` : `Stopped aiming ${set.name}`,
                    onUndo: () => void write({ kind: 'aim', setId: set.id, aimedAt: before }),
                }),
        );
    };

    const bringBack = (set: SheetSet) => {
        setUnfoldedSetId(null);
        void write({ kind: 'bring-back', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Brought back ${set.name}`, onUndo: () => void write({ kind: 'skip-set', setId: set.id }) }),
        );
    };

    const markPlayed = (set: SheetSet) => {
        setUnfoldedSetId(null);
        void write({ kind: 'set-played', setId: set.id }).then(
            (answer) =>
                answer &&
                offerUndo({
                    message: `${set.name} marked as played`,
                    onUndo: () => void write({ kind: 'set-not-played', setId: set.id, setSongIds: answer.ticked }),
                }),
        );
    };

    const showsWho = canArrange || canAim;
    const canReorder = canArrange && active.filter(({ tonight }) => tonight.state === 'to_come').length > 1;
    const reordering = isReordering && canReorder;
    const sections: { label: string; rows: typeof shown }[] = [
        { label: 'Now', rows: active.filter(({ tonight }) => tonight.state === 'on_now') },
        { label: 'Still to come', rows: active.filter(({ tonight }) => tonight.state === 'to_come') },
        { label: 'Played', rows: played },
        { label: 'Skipped tonight', rows: skipped },
    ];

    // A free jam is on the stage, not in the running order: it shows above it (agreed 2026-12-24).
    const freeJamOn = sheet.status === 'in_session' && !sheet.tonight?.now ? (sheet.tonight?.free_jam ?? null) : null;
    const row = ({ set, tonight }: (typeof shown)[number]) => {
        const isActive = tonight.state === 'on_now' || tonight.state === 'to_come';
        const index = active.findIndex((candidate) => candidate.set.id === set.id);
        const isUnfolded = unfoldedSetId === set.id && !reordering;
        const forYou = isActive ? whatsInItForYouOnSet(set) : null;
        const timing = isActive ? timings.get(set.id) : undefined;
        // Members only hear when a set won't be played, which explains its "–".
        const status =
            timing && tonight.state === 'to_come' && !reordering
                ? showsWho
                    ? setStatus(set, timing)
                    : timing.is_owner_present
                      ? null
                      : setStatus(set, timing)
                : null;
        const playedSongs = set.songs.filter((song) => song.played_at !== null).length;
        const detail =
            tonight.state === 'on_now'
                ? `Song ${Math.min(playedSongs + 1, set.songs.length)} of ${set.songs.length}${now && now.set.id === set.id ? ` · ${now.song.title}` : ''}`
                : tonight.state === 'to_come'
                  ? timing && showsTimes
                      ? setDetail(set, timing, showsWho)
                      : // Members have no time column (agreed 2026-12-25): the aim joins the detail.
                        [
                            `${set.songs.filter(isStillToCome).length} ${set.songs.filter(isStillToCome).length === 1 ? 'song' : 'songs'}`,
                            !showsTimes && set.aimed_at ? `aim ${set.aimed_at.slice(0, 5)}` : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')
                  : null;

        return (
            <li key={set.id} ref={slideRef(set.id)} className="flex flex-col">
                <div
                    className={cn(
                        'flex items-center gap-2.5 rounded-[3px] pr-1.5 pl-2.5 text-body',
                        tonight.state === 'on_now'
                            ? 'bg-live-ink/10 py-2 shadow-[inset_3px_0_0_var(--color-on-air)]'
                            : isActive
                              ? 'bg-live-ink/8 py-2'
                              : 'py-1 opacity-60',
                        isUnfolded && 'outline-[1.5px] outline-live-ink/60',
                    )}
                >
                    {showsTimes ? <TimeCell timing={timing} state={tonight.state} place={tonight.place} aimedAt={set.aimed_at} /> : null}
                    <button
                        type="button"
                        aria-label={`${set.name}: who's on`}
                        aria-expanded={isUnfolded}
                        aria-controls={`who-on-${set.id}`}
                        disabled={reordering}
                        onClick={() => setUnfoldedSetId(isUnfolded ? null : set.id)}
                        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left leading-snug focus-visible:outline-2 focus-visible:outline-live-ink"
                    >
                        <b className="flex items-center gap-1 font-semibold">
                            {set.name}
                            {reordering ? null : (
                                <ChevronDownIcon
                                    className={cn('size-4 flex-none opacity-75 transition-transform motion-reduce:transition-none', isUnfolded && 'rotate-180')}
                                    aria-hidden="true"
                                />
                            )}
                        </b>
                        <span className="text-detail opacity-75">{isActive ? set.owner.name : rowNote(set, tonight)}</span>
                        {detail && !reordering ? <span className="text-detail opacity-85">{detail}</span> : null}
                        {forYou && !reordering ? (
                            <span className="text-detail font-semibold">
                                {forYou.yours ? <span className="text-sky-300">{forYou.yours}</span> : null}
                                {forYou.yours && forYou.open ? ' · ' : null}
                                {forYou.open ? <span className="text-desk-action">{forYou.open}</span> : null}
                            </span>
                        ) : null}
                        {status ? (
                            <span
                                className={cn(
                                    'mt-1 self-start rounded-[3px] px-1.5 text-tag font-bold',
                                    status.isReady ? 'bg-emerald-300/15 text-emerald-300' : 'bg-desk-action/15 text-desk-action',
                                )}
                            >
                                {status.words}
                            </span>
                        ) : null}
                    </button>
                    {reordering && tonight.state === 'to_come' ? (
                        <span className="flex shrink-0 gap-1">
                            <button
                                type="button"
                                aria-label={`Move ${set.name} up`}
                                className={cn(arrow, 'disabled:opacity-30')}
                                disabled={!(index > 0 && active[index - 1]?.tonight.state === 'to_come')}
                                onClick={() => move(index, -1)}
                            >
                                <ArrowUpIcon className="size-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                aria-label={`Move ${set.name} down`}
                                className={cn(arrow, 'disabled:opacity-30')}
                                disabled={index >= active.length - 1}
                                onClick={() => move(index, 1)}
                            >
                                <ArrowDownIcon className="size-4" aria-hidden="true" />
                            </button>
                        </span>
                    ) : null}
                </div>
                {isUnfolded ? (
                    <WhoIsOn
                        id={`who-on-${set.id}`}
                        set={set}
                        isActive={isActive}
                        isIndented={showsTimes}
                        onGoToSet={onGoToSet}
                        controls={[
                            canAim && isActive ? (
                                <AimAt key="aim" set={set} suggested={timing?.starts_at ?? null} onAim={(aimedAt) => aim(set, aimedAt)} />
                            ) : null,
                            canArrange && tonight.state === 'played' && set.abilities.reset_played ? (
                                <button
                                    key="not-played"
                                    type="button"
                                    className={small}
                                    onClick={() => {
                                        setUnfoldedSetId(null);
                                        notPlayedAfterAll(set);
                                    }}
                                >
                                    Not played after all
                                </button>
                            ) : null,
                            canArrange && tonight.state === 'skipped' ? (
                                <button key="bring-back" type="button" className={small} onClick={() => bringBack(set)}>
                                    Bring back
                                </button>
                            ) : null,
                            canArrange && tonight.state === 'to_come' && sheet.status === 'in_session' && set.songs.some(isStillToCome) ? (
                                <button key="on-now" type="button" className={small} onClick={() => putOnNow(set)}>
                                    Put on now
                                </button>
                            ) : null,
                            canArrange && isActive ? (
                                <button key="skip" type="button" className={small} onClick={() => skipTonight(set)}>
                                    Skip tonight
                                </button>
                            ) : null,
                            canArrange && isActive && sheet.status === 'in_session' ? (
                                <button key="played" type="button" className={small} onClick={() => markPlayed(set)}>
                                    Mark as played
                                </button>
                            ) : null,
                        ].filter(Boolean)}
                    />
                ) : null}
            </li>
        );
    };

    return (
        <>
            <div className="flex min-h-11 items-center justify-between gap-3">
                <p className="text-detail opacity-75">{showsTimes && sheet.timings && sheet.timings.sets.length > 0 ? 'Times are estimates' : null}</p>
                {canReorder ? (
                    <button
                        type="button"
                        aria-pressed={reordering}
                        className={cn(small, reordering && 'no-underline')}
                        onClick={() => setIsReordering(!reordering)}
                    >
                        {reordering ? 'Done' : 'Reorder'}
                    </button>
                ) : null}
            </div>
            {/* One list, in running order; the section names are for the eye only. */}
            <ol aria-label="Running order" className="flex flex-col gap-1.5">
                {freeJamOn ? (
                    <>
                        <li role="presentation" aria-hidden="true" className="text-tag tracking-wide uppercase opacity-70">
                            Now
                        </li>
                        <li className="flex min-h-15 items-center gap-2.5 rounded-[3px] bg-live-ink/10 py-2 pr-1.5 pl-2.5 text-body shadow-[inset_3px_0_0_var(--color-on-air)]">
                            {showsTimes ? (
                                <span className="w-12 shrink-0 self-start pt-0.5 leading-tight tabular-nums">
                                    <b className="block font-semibold">Now</b>
                                    <span className="block text-detail opacity-75">since {freeJamSince(freeJamOn)}</span>
                                </span>
                            ) : null}
                            <span className="flex flex-col leading-snug">
                                <b className="font-semibold">{freeJamName(freeJamOn)}</b>
                                {showsTimes ? null : <span className="text-detail opacity-75">since {freeJamSince(freeJamOn)}</span>}
                            </span>
                        </li>
                    </>
                ) : null}
                {sections.flatMap(({ label, rows }) =>
                    rows.length === 0
                        ? []
                        : [
                              <li key={label} role="presentation" aria-hidden="true" className="mt-2 text-tag tracking-wide uppercase opacity-70 first:mt-0">
                                  {label}
                              </li>,
                              ...rows.map(row),
                          ],
                )}
            </ol>
            {finish ? (
                <div className="mt-3 border-t border-live-ink/25 pt-2 text-detail">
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

/**
 * A set's time column: "21:15" over "25 min", with "aim 21:00" under it (amber when 10 min or more
 * off); "Now" over what's left on the set on now; its place, with any aim, when there are no times; "–" when it
 * won't be played.
 */
function TimeCell({
    timing,
    state,
    place,
    aimedAt,
}: {
    timing: SetTiming | undefined;
    state: SetTonight['state'];
    place: number | null;
    aimedAt: string | null;
}) {
    if (!timing) {
        return (
            <span className="w-12 shrink-0 self-start pt-0.5 leading-tight">
                <span className="block font-display text-detail font-bold opacity-70" aria-hidden="true">
                    {state === 'on_now' ? 'Now' : state === 'played' ? '✓' : state === 'skipped' ? '–' : place}
                </span>
                {aimedAt !== null && state === 'to_come' ? (
                    <span className="mt-0.5 block text-tag tabular-nums opacity-75">aim {aimedAt.slice(0, 5)}</span>
                ) : null}
            </span>
        );
    }

    const isOnNow = state === 'on_now';
    const isFarOff = timing.minutes_off_aim !== null && Math.abs(timing.minutes_off_aim) >= 10;

    return (
        <span className="w-12 shrink-0 self-start pt-0.5 leading-tight tabular-nums">
            <b className="block font-semibold">{isOnNow ? 'Now' : (timing.starts_at ?? '–')}</b>
            {isOnNow ? (
                // Running over: say nothing rather than "0 min left".
                timing.minutes > 0 ? (
                    <span className="block text-detail opacity-75">{minutesInWords(timing.minutes)} left</span>
                ) : null
            ) : timing.starts_at !== null ? (
                <span className="block text-detail opacity-75">{minutesInWords(timing.minutes)}</span>
            ) : null}
            {timing.aimed_at !== null && !isOnNow ? (
                <span className={cn('mt-0.5 block text-tag', isFarOff ? 'text-desk-action' : 'opacity-75')}>aim {timing.aimed_at}</span>
            ) : null}
        </span>
    );
}

/** "Aim at [21:15] Save", and Stop aiming once it's aimed: the host and admins, in a set's ⋯. */
function AimAt({ set, suggested, onAim }: { set: SheetSet; suggested: string | null; onAim: (aimedAt: string | null) => void }) {
    const [time, setTime] = useState(roundToFiveMinutes(set.aimed_at ?? suggested ?? ''));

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
            <span className="flex items-center gap-2 text-body font-semibold">
                <span aria-hidden="true">Aim at</span>
                <FiveMinuteTime
                    label="Aim at"
                    value={time}
                    onChange={setTime}
                    selectClassName="border border-live-ink/45 bg-live text-input text-live-ink [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-live-ink"
                />
            </span>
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
function EmptyStage({ sheet, set, onStart, onFreeJam }: { sheet: JamSheet; set: SheetSet; onStart: () => void; onFreeJam: () => void }) {
    const timing = timingsBySet(sheet).get(set.id);
    const lastPlayed = setsInRunningOrder(sheet)
        .filter(({ tonight }) => tonight.state === 'played')
        .at(-1)?.set;
    const canStart = sheet.abilities.move_on;
    const ready = canStart && timing ? readiness(set, timing) : null;
    const songs = set.songs.filter(isStillToCome).length;
    const details = canStart
        ? [set.owner.name, `${songs} ${songs === 1 ? 'song' : 'songs'}`, timing && timing.minutes > 0 ? `about ${minutesInWords(timing.minutes)}` : null]
        : [set.owner.name, set.aimed_at ? `aim ${set.aimed_at.slice(0, 5)}` : null];

    return (
        <>
            <p className="flex items-center gap-1.5 text-tag opacity-85">
                <span className="size-2 rounded-full border-2 border-live-ink/60" aria-hidden="true" />
                {lastPlayed ? `Nothing on · ${lastPlayed.name} played` : 'Nothing on yet'}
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
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button type="button" className={primary} onClick={onStart}>
                        Start {set.name} →
                    </button>
                    {/* Something unplanned on stage that isn't a set (agreed 2026-12-24). */}
                    <button type="button" className={ghost} onClick={onFreeJam}>
                        Free jam
                    </button>
                </div>
            ) : null}
        </>
    );
}

/**
 * A free jam on stage (agreed 2026-12-24, mock-up https://claude.ai/artifact/UGAjKUmUY9PWjQBZ3gMk9s):
 * its name and when it started. The host and admins can start the next set (which ends it), name
 * it, or end it; everyone else just sees it.
 */
function FreeJam({
    freeJam,
    upFirst,
    canRun,
    opensTheView,
    onOpen,
    onStart,
    onName,
    onEnd,
}: {
    freeJam: { name: string | null; since: string };
    upFirst: SheetSet | null;
    canRun: boolean;
    opensTheView: boolean;
    onOpen: () => void;
    onStart: (set: SheetSet) => void;
    onName: (name: string | null) => void;
    onEnd: () => void;
}) {
    const [isNaming, setIsNaming] = useState(false);
    const [typed, setTyped] = useState(freeJam.name ?? '');

    return (
        <>
            <OpensTheView isOn={opensTheView} onOpen={onOpen}>
                <p className="flex items-center gap-1.5 text-tag opacity-85">
                    <Dot />
                    Now
                </p>
                <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-title">
                    {freeJamName(freeJam)}
                    <span className="font-sans text-body font-normal opacity-80">since {freeJamSince(freeJam)}</span>
                </p>
            </OpensTheView>
            {canRun && isNaming ? (
                <form
                    className="mt-2.5 flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        const name = typed.trim() === '' ? null : typed.trim();
                        setIsNaming(false);

                        if (name !== freeJam.name) {
                            onName(name);
                        }
                    }}
                >
                    <input
                        aria-label="Name"
                        value={typed}
                        maxLength={60}
                        placeholder="Free jam"
                        onChange={(event) => setTyped(event.target.value)}
                        className="min-h-10 min-w-0 flex-1 rounded-[3px] border border-live-ink/45 bg-transparent px-2 text-input text-live-ink placeholder:text-live-ink/50 focus-visible:outline-2 focus-visible:outline-live-ink"
                    />
                    <button type="submit" className={small}>
                        Save
                    </button>
                    <button type="button" className={small} onClick={() => setIsNaming(false)}>
                        Cancel
                    </button>
                </form>
            ) : canRun ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {upFirst ? (
                        <button type="button" className={primary} onClick={() => onStart(upFirst)}>
                            Start {upFirst.name} →
                        </button>
                    ) : null}
                    <button
                        type="button"
                        className={ghost}
                        onClick={() => {
                            setTyped(freeJam.name ?? '');
                            setIsNaming(true);
                        }}
                    >
                        Rename
                    </button>
                    <button type="button" className={ghost} onClick={onEnd}>
                        End free jam
                    </button>
                </div>
            ) : null}
        </>
    );
}

/**
 * The top of the strip on the jam's page (what's on, the song, who's on it) opens the running
 * order full screen (agreed 2026-12-24, mock-up https://claude.ai/artifact/Mw2pqyM8JWYkU4vVf277zF).
 * Tapping the words does it; the › is the keyboard way in. The strip's own buttons sit outside it.
 */
function OpensTheView({ isOn, onOpen, children }: { isOn: boolean; onOpen: () => void; children: ReactNode }) {
    if (!isOn) {
        return <>{children}</>;
    }

    return (
        <div className="relative cursor-pointer pr-9" onClick={onOpen}>
            {children}
            <button
                type="button"
                aria-label="Open the running order"
                onClick={(event) => {
                    event.stopPropagation();
                    onOpen();
                }}
                className="absolute -top-1.5 -right-2 inline-grid size-10 place-items-center rounded-[3px] focus-visible:outline-2 focus-visible:outline-live-ink"
            >
                <ChevronRightIcon className="size-5 opacity-85" aria-hidden="true" />
            </button>
        </div>
    );
}

/**
 * A set unfolded in the running order (agreed 2026-12-24, mock-up https://claude.ai/artifact/MrN57gMD5HuyZb2pyUq3Ac,
 * option A): its songs still to come (all of them once it's played or skipped), each with its parts
 * as small tags in the sheet's colours, and "Go to Priya's set ›", which closes the view and shows
 * the set on the sheet. Read-only: signing up happens on the sheet.
 */
function WhoIsOn({
    id,
    set,
    isActive,
    isIndented,
    onGoToSet,
    controls,
}: {
    id: string;
    set: SheetSet;
    isActive: boolean;
    /** Under the set's name, past the time column (the host and admins only). */
    isIndented: boolean;
    onGoToSet?: (setId: number) => void;
    controls: ReactNode[];
}) {
    // Skipped songs stay in view (agreed 2026-12-25): they can come back later in the night.
    const songs = isActive ? set.songs.filter((song) => song.played_at === null) : set.songs;
    const hasControls = controls.length > 0;

    return (
        <div id={id} className={cn('-mt-0.5 rounded-b-[3px] bg-live-ink/8 pr-2.5 pb-2.5', isIndented ? 'pl-[4.25rem]' : 'pl-2.5')}>
            {hasControls ? (
                <div role="group" aria-label={set.name} className="flex flex-wrap gap-2 border-b border-live-ink/20 pt-2 pb-2.5">
                    {controls}
                </div>
            ) : null}
            {songs.length === 0 ? <p className="py-2 text-detail opacity-75">No songs left</p> : null}
            <ul aria-label={`Who's on ${set.name}`}>
                {songs.map((song) => (
                    <li key={song.id} className="border-t border-live-ink/15 py-2 first:border-t-0">
                        <p className="text-body">
                            <b className="font-semibold">{song.title}</b> <span className="opacity-75">{song.artist}</span>
                            {song.is_skipped && song.played_at === null ? <span className="ml-2 text-tag text-action-ink">Skipped</span> : null}
                        </p>
                        {song.slots.length > 0 ? (
                            <ul aria-label={`Parts on ${song.title}`} className="mt-1.5 flex flex-wrap gap-1">
                                {song.slots.map((slot) => (
                                    <PartTag key={slot.id} slot={slot} />
                                ))}
                            </ul>
                        ) : null}
                        <div className="mt-2">
                            <SongLinks song={song} tone="live" />
                        </div>
                    </li>
                ))}
            </ul>
            {onGoToSet ? (
                <button type="button" className={cn(small, 'mt-1 gap-1')} onClick={() => onGoToSet(set.id)}>
                    Go to {set.name}
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </button>
            ) : null}
        </div>
    );
}

/** "DRUMS / Jo": a part in the running order, in the sheet's colours (others green, open amber, you blue). */
function PartTag({ slot }: { slot: SheetSong['slots'][number] }) {
    const isYou = slot.person?.kind === 'you';
    const who = slot.person === null ? 'Open' : isYou ? 'You' : slot.person.name;

    return (
        <li
            className={cn(
                'rounded-[3px] px-1.5 py-0.5 leading-tight',
                slot.person === null
                    ? 'border-[1.5px] border-dashed border-desk-action text-desk-action'
                    : isYou
                      ? 'bg-you-soft text-you-ink'
                      : 'bg-others-soft text-others-ink',
            )}
        >
            <span className="block text-tag tracking-wide uppercase opacity-80">{slot.part.name}</span>
            <span className="block text-detail font-semibold">{who}</span>
        </li>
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
