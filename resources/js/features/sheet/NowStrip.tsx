import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { ArrowsRightLeftIcon, MusicalNoteIcon, UserIcon } from '@heroicons/react/24/outline';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { filledButton } from '@/components/buttons';
import { FiveMinuteTime, roundToFiveMinutes } from '@/components/FiveMinuteTime';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { dayWordTitle, jamDate } from '@/lib/dates';
import type { JamSheet, SheetSet } from './queries';
import {
    freeJamName,
    freeJamSince,
    finishInWords,
    minutesInWords,
    readiness,
    timingsBySet,
    setFacts,
    type SetFact,
    setStatus,
    seesEstimates,
    songStartsAt,
    type SetTiming,
    isStillToCome,
    ordinal,
    setsInRunningOrder,
    upcoming,
    upcomingForYou,
    seesRunningOrder,
    whatsInItForYouOnSet,
    yourNextTurn,
    yourTurnInWords,
    type SetTonight,
    needsOf,
    type SetNeeds,
    opensRunSheet,
    setsNotGoing,
    goingWord,
} from './tonight';
import { setStripShowing } from '@/lib/liveCorner';
import { useFlashOnChange, useSlideIntoPlace } from '@/lib/motion';
import { useOpenRunningOrder } from './LiveView';
import { useNotPlayedAfterAll, useTonight, type TonightWrite } from './tonightQueries';
import { NeedsTags, ToCallOut, WhoPlaysInWords } from './RunSheet';
import { RunSheetSong } from './RunSheetSong';

// On the navy live surfaces (agreed 2026-12-24): one filled amber button, as everywhere, and the
// other controls as plain underlined words.
export const primary = cn(filledButton, 'gap-1.5');
const ghost =
    'inline-flex min-h-11 items-center px-2 text-body font-semibold text-live-ink underline decoration-live-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';
/** A tool as a plain word on the run sheet's paper rows. */
const paperWord =
    'inline-flex min-h-10 items-center px-1 text-body font-semibold text-ink underline decoration-ink/40 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:no-underline disabled:opacity-45';
const small =
    'inline-flex min-h-10 items-center px-1 text-body font-semibold text-live-ink underline decoration-live-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink disabled:no-underline disabled:opacity-45';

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
    // Members see only the set on stage: what's next across sets is the host's (user decision 2027-01-01).
    const shown = upcomingForYou(sheet);
    // Nothing's on until a set is started (agreed 2026-12-24): then the first song in the list is still to come.
    const now = isLive && sheet.tonight?.now && list[0]?.song.id === sheet.tonight.now.set_song_id ? list[0] : null;
    // The set on stage stays there, even with every song ticked, until it's finished (agreed 2026-12-25).
    const stageNow = isLive ? sheet.tonight?.now : null;
    const stageSet = stageNow ? (sheet.sets.find((set) => set.id === stageNow.set_id) ?? null) : null;
    const stage = stageSet && stageNow ? { set: stageSet, song: now?.song ?? null, since: stageNow.since } : null;
    const upFirst = isLive && !stage ? (list[0]?.set ?? null) : null;
    const after = now ? shown[1] : undefined;
    const nextTurn = isLive ? yourNextTurn(shown) : null;
    const turn = nextTurn && !now ? { ...nextTurn, songsAway: nextTurn.songsAway + 1 } : nextTurn;
    // Agreed 2026-12-24: when your song is the next one, the Then line says so and the blue box goes.
    const isYoursNext = turn !== null && turn.songsAway === 1 && after !== undefined;

    const freeJam = isLive && !stage ? (sheet.tonight?.free_jam ?? null) : null;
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
                offerUndo({
                    message: name ? `Named the free jam ${name}` : 'Back to Free jam',
                    onUndo: () => void write({ kind: 'name-free-jam', name: was }),
                }),
        );
    };

    return { write, offerUndo, isLive, list, now, stage, upFirst, after, turn, isYoursNext, startSet, freeJam, startFreeJam, endFreeJam, nameFreeJam };
}

/** Asks the jam's sheet to show a set; cancelled (handled) by the sheet that has it. */
export const goToSetEvent = 'backstage:go-to-set';

/**
 * The sheet on the jam's day: the run sheet's "Sheet ›" unfolds a set here and brings it into view.
 * The one line (`TonightLine`) sits under the jam's name, in the header.
 */
export function SheetWithNowStrip({ sheet, onGoToSet, children }: { sheet: JamSheet; onGoToSet: (setId: number) => void; children: ReactNode }) {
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

    return <>{children}</>;
}

/** "You're up next" (agreed 2026-12-26: "next" alone was vague). */
export function yourTurnShort(songsAway: number): string {
    return songsAway === 0 ? "You're on" : songsAway === 1 ? "You're up next" : `You're on in ${songsAway} songs`;
}

/**
 * The Now strip on the jam's day. Before it's started: when it's due, and Start the jam for the host.
 * While it's on: the song on now and who's on it, when you're up, Next song, Skip and ending the
 * set for whoever's on stage, and the way into the full-screen running order for everyone. On a
 * wide screen it's a column beside the sheet, with the next few songs. Inside the full-screen view
 * (`isInView`) it has the running order under it instead, and no Hide.
 */
export function NowStrip({ sheet }: { sheet: JamSheet }) {
    const { write, offerUndo, isLive, now, upFirst, turn, startSet, freeJam, startFreeJam, endFreeJam, nameFreeJam } = useNight(sheet);
    const tonight = sheet.tonight;

    if (tonight === null) {
        return null;
    }

    return (
        <section aria-label={isLive ? 'Now' : dayWordTitle(sheet.day_word)} data-theme="night" className="rounded-[4px] bg-live px-4 pt-2.5 pb-3 text-live-ink">
            {isLive ? (
                freeJam ? (
                    <FreeJam
                        freeJam={freeJam}
                        upFirst={sheet.abilities.move_on ? upFirst : null}
                        canRun={sheet.abilities.move_on}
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
                    {/* Planning before the day (user decision 2027-01-01): the date, and where Start the jam will be. */}
                    <p className="flex items-center gap-1.5 text-body font-semibold">
                        {sheet.plan !== null ? jamDate(sheet.starts_on) : 'Tonight'} · starts at {tonight.goes_live_at}
                    </p>
                    {sheet.plan !== null ? <p className="text-detail opacity-75">Start the jam shows here on the day.</p> : null}
                    {sheet.abilities.start_jam ? <StartTheJam sheet={sheet} write={write} offerUndo={offerUndo} /> : null}
                </div>
            )}

            {turn ? (
                <p className="mt-2.5 rounded-[3px] bg-you-soft px-2.5 py-2 text-body font-semibold text-you-ink">
                    {yourTurnInWords(turn, now?.set.id)}
                    {turn.songsAway > 0 && seesEstimates(sheet) && songStartsAt(sheet, turn.song.id) ? (
                        <span className="font-normal"> · about {songStartsAt(sheet, turn.song.id)}</span>
                    ) : null}
                </p>
            ) : null}
        </section>
    );
}

/**
 * The host's Start the jam (only ever started by hand, user decision 2026-12-30), with Undo.
 */
function StartTheJam({
    sheet,
    write,
    offerUndo,
}: {
    sheet: JamSheet;
    write: ReturnType<typeof useNight>['write'];
    offerUndo: ReturnType<typeof useNight>['offerUndo'];
}) {
    return (
        <button
            type="button"
            className={cn(primary, 'self-start')}
            onClick={() =>
                void write({ kind: 'start' }).then(
                    (answer) => answer && offerUndo({ message: `${sheet.name} is live`, onUndo: () => void write({ kind: 'unstart' }) }),
                )
            }
        >
            Start the jam
        </button>
    );
}

/**
 * The jam page's one line (agreed 2026-12-25, mock-up https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA):
 * what's on and what's next, with "Run sheet ›" for the host and admins (amber); members have the
 * sheet right below it. Running the night happens there; the sheet below shows marks only.
 */
export function TonightLine({ sheet }: { sheet: JamSheet }) {
    const { isLive, stage, upFirst, turn, freeJam, write, offerUndo } = useNight(sheet);
    const openRunningOrder = useOpenRunningOrder();
    const lineRef = useRef<HTMLElement>(null);
    const [isOnScreen, setIsOnScreen] = useState(true);

    // The Live badge steps aside while the line is on screen, and comes back once it scrolls away.
    useEffect(() => {
        const line = lineRef.current;

        if (!line || typeof IntersectionObserver === 'undefined') {
            return;
        }

        const observer = new IntersectionObserver(([entry]) => setIsOnScreen(entry?.isIntersecting ?? true));
        observer.observe(line);

        return () => observer.disconnect();
    }, []);

    useEffect(() => setStripShowing(isOnScreen), [isOnScreen]);

    if (sheet.tonight === null) {
        return null;
    }

    const all = setsInRunningOrder(sheet);
    // What's next across sets is the host's call until they start it (user decision 2027-01-01).
    const seesOrder = seesRunningOrder(sheet);
    const nextSet = seesOrder ? all.find(({ tonight }) => tonight.state === 'to_come')?.set : undefined;
    const lastPlayed = all.filter(({ tonight }) => tonight.state === 'played').at(-1)?.set;
    const ticked = stage ? stage.set.songs.filter((song) => song.played_at !== null).length : 0;
    const [title, detail] = !isLive
        ? // Started by hand (user decision 2026-12-30): once it's due, the host is asked to start it here.
          [
              'Tonight',
              !sheet.tonight.is_due
                  ? `Starts at ${sheet.tonight.goes_live_at}`
                  : sheet.abilities.start_jam
                    ? `Not started yet · due at ${sheet.tonight.goes_live_at}`
                    : 'Starting soon',
          ]
        : stage
          ? [
                stage.set.name,
                [`${ticked} of ${stage.set.songs.length}`, !seesOrder ? null : nextSet ? `${nextSet.name} next` : 'last set'].filter(Boolean).join(' · '),
            ]
          : freeJam
            ? [freeJamName(freeJam), [`since ${freeJamSince(freeJam)}`, seesOrder && upFirst ? `${upFirst.name} next` : null].filter(Boolean).join(' · ')]
            : upFirst
              ? [lastPlayed ? 'Nothing on' : 'Nothing on yet', seesOrder ? `${upFirst.name} ${lastPlayed ? 'up next' : 'up first'}` : null]
              : ["That's everything on the sheet", null];
    const isOn = isLive && (stage !== null || freeJam !== null);

    const askToStart = !isLive && sheet.tonight.is_due && sheet.abilities.start_jam;
    const line = (
        <section
            ref={lineRef}
            aria-label={isLive ? 'Now' : dayWordTitle(sheet.day_word)}
            data-theme="night"
            className={cn(
                'flex items-center gap-2.5 py-2 pr-2 pl-3.5 text-live-ink',
                !askToStart && 'rounded-[4px] bg-live shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]',
            )}
        >
            {isOn ? <Dot /> : <span className="size-2 flex-none rounded-full border-2 border-live-ink/60" aria-hidden="true" />}
            <p className="min-w-0 flex-1 leading-snug">
                <b className="block truncate font-semibold">{title}</b>
                {detail || turn ? (
                    <span className="block truncate text-detail opacity-80">
                        {detail}
                        {turn ? (
                            <>
                                {detail ? ' · ' : null}
                                <span className="font-semibold text-sky-300">{yourTurnShort(turn.songsAway)}</span>
                            </>
                        ) : null}
                    </span>
                ) : null}
            </p>
            {opensRunSheet(sheet) ? (
                // Members have the sheet right below in running order, so the line has no link for them (agreed 2026-12-27).
                <button
                    type="button"
                    aria-label="Run sheet"
                    onClick={() => openRunningOrder(sheet.id)}
                    // Amber words, not a second filled button beside "I'm here" (agreed 2026-12-26).
                    className="inline-flex min-h-11 shrink-0 items-center gap-0.5 px-1.5 text-body font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-live-ink"
                >
                    Run sheet
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </button>
            ) : null}
        </section>
    );

    if (!askToStart) {
        return line;
    }

    // Past the start time and not started: the line grows the host's Start the jam (agreed 2026-12-30).
    return (
        <div className="flex flex-col gap-2 rounded-[4px] bg-live pb-3 text-live-ink shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]" data-theme="night">
            {line}
            <div className="px-3.5">
                <StartTheJam sheet={sheet} write={write} offerUndo={offerUndo} />
            </div>
        </div>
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
            return 'Skipped';
        default:
            return `${set.owner.name} · ${songs}`;
    }
}

/**
 * The running order, for everyone to see (the run sheet, agreed 2026-12-25, mock-up
 * https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA). Tapping a set unfolds it in place, with no menus:
 * for the host and admins its tools as plain words (Put on now · ↑ Up · ↓ Down · Aim at · Skip ·
 * Sheet ›), each with Undo; then its songs with who's on them in plain words, and what it needs. Folded,
 * the host sees who isn't coming (red, definite), who isn't in yet (grey) and how many parts are needed.
 * The set on now sits above the list, so it isn't in it.
 *
 * Each set still to come shows its estimated start and length for the host and admins, and the foot says
 * when it all finishes against the jam's end. Never promised: they move as the night does.
 */
const moveButton =
    'grid h-9 w-11 place-items-center rounded-[3px] bg-rule text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-35 enabled:active:bg-line';

/**
 * On the run sheet (agreed 2026-12-27, mock-up https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v)
 * the list folds away Played and Skipped, ends Still to come with `afterToCome` ("+ Start a new
 * set"), shows `inPlace` (a set just started, with its songs) in its place in the order, and leaves
 * the finish time to the foot of the page.
 */
type RunSheetExtras = { afterToCome?: ReactNode; inPlace?: { setId: number; content: ReactNode } | null; foldsPast?: boolean; showsFinish?: boolean };

export function RunningOrderList({
    sheet,
    onGoToSet,
    afterToCome,
    inPlace = null,
    foldsPast = false,
    showsFinish = true,
}: { sheet: JamSheet; onGoToSet?: (setId: number) => void } & RunSheetExtras) {
    const { write, stage } = useNight(sheet);
    const [openPast, setOpenPast] = useState<string[]>([]);
    // "Aim for ⌄" among a set's tools opens its time (agreed 2026-12-27, mock-up https://claude.ai/artifact/CwC4jyrKT7Z635CfCNhiLN).
    const [aimingSetId, setAimingSetId] = useState<number | null>(null);
    const { offerUndo } = useUndo();
    const notPlayedAfterAll = useNotPlayedAfterAll(sheet.id);
    // One set unfolded at a time.
    const [unfoldedSetId, setUnfoldedSetId] = useState<number | null>(null);
    const canArrange = sheet.abilities.arrange;
    // Moving and skipping sets works any day before the jam finishes (user decision 2027-01-01).
    const canPlan = sheet.abilities.plan;
    const canAim = sheet.abilities.aim;
    const isLive = sheet.status === 'in_session';
    const timings = timingsBySet(sheet);
    // Estimated times are for the host and admins; members see places and aimed times.
    const showsTimes = seesEstimates(sheet);
    const all = setsInRunningOrder(sheet);
    const active = all.filter(({ tonight }) => tonight.state === 'on_now' || tonight.state === 'to_come');
    const played = all.filter(({ tonight }) => tonight.state === 'played');
    const skipped = all.filter(({ tonight }) => tonight.state === 'skipped');
    const shown = [...active, ...played, ...skipped];
    // Sets whose owner said they aren't going sit under their own heading, with no time and no
    // arrows, keeping their place for if they come after all (agreed 2026-12-28, mock-up
    // https://claude.ai/artifact/V3R37d3XzyoimJNtSidoWW).
    const notGoing = setsNotGoing(sheet);
    const going = active.filter(({ set }) => !notGoing.has(set.id));
    const notGoingRows = active.filter(({ set }) => notGoing.has(set.id));
    // "Not going" before the jam, "Not coming" once check-in opens (agreed 2026-12-28).
    const word = goingWord(sheet);
    const order = shown.map(({ set }) => set.id);
    // Sets slide to their new places, and the one moved glows (agreed 2026-12-24).
    const [lastMovedId, setLastMovedId] = useState<number | null>(null);
    const slideRef = useSlideIntoPlace(order, lastMovedId);

    const move = (index: number, by: -1 | 1) => {
        // Past the next set that's going, leaving the not-going ones where they are.
        const moved = going[index]?.set.id;
        const target = going[index + by]?.set.id;

        if (moved === undefined || target === undefined) {
            return;
        }

        setLastMovedId(moved);

        const ids = active.map(({ set }) => set.id).filter((id) => id !== moved);
        ids.splice(ids.indexOf(target) + (by === 1 ? 1 : 0), 0, moved);
        const next = [...ids, ...played.map(({ set }) => set.id), ...skipped.map(({ set }) => set.id)];
        const name = going[index]?.set.name ?? 'The set';

        void write({ kind: 'order', setIds: next }).then((answer) => {
            const place = (answer?.sheet.tonight ?? answer?.sheet.plan)?.sets.find((set) => set.set_id === moved)?.place;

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

                        if (stage) {
                            void write({ kind: 'back-on-stage', setId: stage.set.id, since: stage.since });
                        }
                    },
                });
            }
        });
    };

    // Skip ("Not tonight" until 2027-01-01): a word that reads the same on any day.
    const skip = (set: SheetSet) => {
        setUnfoldedSetId(null);
        void write({ kind: 'skip-set', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Skipped ${set.name}`, onUndo: () => void write({ kind: 'bring-back', setId: set.id }) }),
        );
    };

    const aim = (set: SheetSet, aimedAt: string | null) => {
        const before = set.aimed_at;
        setAimingSetId(null);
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

    const showsWho = canArrange || canAim;
    const hasTimes = showsTimes && sheet.timings !== null && sheet.timings !== undefined && sheet.timings.sets.length > 0;
    const isOnAbove = stage !== null;
    const sections: { label: string; rows: typeof shown }[] = [
        { label: 'Now', rows: isOnAbove ? [] : active.filter(({ tonight }) => tonight.state === 'on_now') },
        // "To play", not "Still to come": "come" is only ever about people (agreed 2026-12-28).
        { label: 'To play', rows: going.filter(({ tonight }) => tonight.state === 'to_come') },
        { label: `Not ${word}`, rows: notGoingRows },
        { label: 'Played', rows: played },
        { label: 'Skipped', rows: skipped },
    ];

    // A free jam is on the stage, not in the running order: it shows above it (agreed 2026-12-24).
    const freeJamOn = isLive && !sheet.tonight?.now ? (sheet.tonight?.free_jam ?? null) : null;
    const row = ({ set, tonight }: (typeof shown)[number]) => {
        const isActive = tonight.state === 'on_now' || tonight.state === 'to_come';
        const isToCome = tonight.state === 'to_come';
        const index = going.findIndex((candidate) => candidate.set.id === set.id);
        const isNotGoing = notGoing.has(set.id);
        const isInPlace = inPlace?.setId === set.id;
        const isUnfolded = unfoldedSetId === set.id && !isInPlace;
        const forYouAll = isActive ? whatsInItForYouOnSet(set) : null;
        // The host's tags already count what's needed; your own parts still show.
        const forYou = forYouAll && showsWho ? (forYouAll.yours ? { yours: forYouAll.yours, open: null } : null) : forYouAll;
        const timing = isActive ? timings.get(set.id) : undefined;
        const needs = isActive ? needsOf(set, isLive) : null;
        // Whose set it is and whether they're here (or going): everyone hears that.
        const status = timing && isToCome && timing.owner !== 'here' ? setStatus(set, timing) : null;
        const detail = isToCome
            ? timing && showsTimes
                ? setFacts(set, timing, showsWho)
                : // Members have no time column (agreed 2026-12-25): the aim joins the detail.
                  setFacts(set, undefined, false, !showsTimes && set.aimed_at ? `aim ${set.aimed_at.slice(0, 5)}` : null)
            : null;
        const canMoveUp = isToCome && index > 0 && going[index - 1]?.tonight.state === 'to_come';
        const canMoveDown = isToCome && index >= 0 && index < going.length - 1;
        const tools = [
            canArrange && isToCome && isLive && set.songs.some(isStillToCome) ? (
                <button key="on-now" type="button" className={paperWord} onClick={() => putOnNow(set)}>
                    Put on now
                </button>
            ) : null,
            canArrange && tonight.state === 'played' && set.abilities.reset_played ? (
                <button
                    key="not-played"
                    type="button"
                    className={paperWord}
                    onClick={() => {
                        setUnfoldedSetId(null);
                        notPlayedAfterAll(set);
                    }}
                >
                    Not played
                </button>
            ) : null,
            canPlan && tonight.state === 'skipped' ? (
                <button key="bring-back" type="button" className={paperWord} onClick={() => bringBack(set)}>
                    Bring back
                </button>
            ) : null,
            canPlan && isActive ? (
                <button key="skip" type="button" className={paperWord} onClick={() => skip(set)}>
                    Skip
                </button>
            ) : null,
            canAim && isActive ? (
                <button
                    key="aim"
                    type="button"
                    aria-expanded={aimingSetId === set.id}
                    className={cn(paperWord, 'gap-0.5')}
                    onClick={() => setAimingSetId(aimingSetId === set.id ? null : set.id)}
                >
                    Aim for
                    <ChevronDownIcon
                        className={cn('size-4 transition-transform motion-reduce:transition-none', aimingSetId === set.id && 'rotate-180')}
                        aria-hidden="true"
                    />
                </button>
            ) : null,
            onGoToSet ? (
                <button
                    key="sheet"
                    type="button"
                    aria-label={`${set.name} on the sheet`}
                    className={cn(paperWord, 'gap-0.5')}
                    onClick={() => onGoToSet(set.id)}
                >
                    Sheet
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </button>
            ) : null,
        ].filter(Boolean);

        return (
            <li
                key={set.id}
                ref={slideRef(set.id)}
                // Unfolded, the outline goes round the whole set, its tools and songs too (agreed 2026-12-26).
                className={cn(
                    'paper flex flex-col rounded-[4px]',
                    !isActive && 'opacity-75',
                    (isUnfolded || isInPlace) && 'outline-2 outline-offset-1 outline-desk-ink/80',
                )}
            >
                <div
                    className={cn(
                        'flex items-center gap-2.5 rounded-[4px] pr-1.5 pl-2.5 text-body',
                        tonight.state === 'on_now' ? 'py-2 shadow-[inset_3px_0_0_var(--color-on-air)]' : isActive ? 'py-2' : 'py-1',
                    )}
                >
                    {showsTimes ? (
                        isNotGoing ? (
                            <span className="w-12 shrink-0" aria-hidden="true" />
                        ) : (
                            <TimeCell timing={timing} state={tonight.state} place={tonight.place} aimedAt={set.aimed_at} />
                        )
                    ) : null}
                    <button
                        type="button"
                        aria-label={set.name}
                        aria-expanded={isUnfolded}
                        aria-controls={`unfolded-${set.id}`}
                        onClick={() => setUnfoldedSetId(isUnfolded ? null : set.id)}
                        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left leading-snug focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        <b className="text-heading">{set.name}</b>
                        {isActive ? (
                            // Each fact under the name says what it is (Icons: one meaning each, agreed 2026-12-27).
                            // Red when they said they aren't going, matching the red tag (agreed 2026-12-28).
                            <span className={cn('flex items-center gap-1 text-detail', isNotGoing ? 'font-semibold text-problem-ink' : 'opacity-75')}>
                                <UserIcon className={cn(factIcon, isNotGoing && 'text-problem-ink')} aria-hidden="true" />
                                {set.owner.name}
                            </span>
                        ) : (
                            <span className="text-detail opacity-75">{rowNote(set, tonight)}</span>
                        )}
                        {detail ? <ChangingDetail facts={detail} /> : null}
                        {forYou ? (
                            <span className="text-detail font-semibold">
                                {forYou.yours ? <span className="text-you-ink">{forYou.yours}</span> : null}
                                {forYou.yours && forYou.open ? ' · ' : null}
                                {forYou.open ? <span className="text-action-ink">{forYou.open}</span> : null}
                            </span>
                        ) : null}
                        {/* Unfolded, the tags give way to the open parts box in their place (agreed 2026-12-27). */}
                        {showsWho && needs && !(isUnfolded && hasNeeds(needs)) ? (
                            <NeedsTags needs={needs} isLive={isLive && status === null} word={word} />
                        ) : null}
                        {status ? (
                            <span
                                className={cn(
                                    'mt-1 self-start rounded-[3px] px-1.5 text-tag font-bold',
                                    status.isProblem ? 'bg-problem-soft text-problem-ink' : 'bg-action-soft text-action-ink',
                                )}
                            >
                                {status.words}
                            </span>
                        ) : null}
                    </button>
                    {/* The ⌄ in the top right corner, as on every drawer, with the arrows under it
                        (agreed 2026-12-27, mock-up https://claude.ai/artifact/DLzpjRNnBkX2LgpTP8CihZ). */}
                    <span className="flex flex-none flex-col items-center gap-1 self-start pt-2">
                        <button
                            type="button"
                            tabIndex={-1}
                            aria-hidden="true"
                            onClick={() => setUnfoldedSetId(isUnfolded ? null : set.id)}
                            className="grid h-6 w-11 place-items-center text-ink"
                        >
                            <ChevronDownIcon
                                className={cn('size-5 opacity-75 transition-transform motion-reduce:transition-none', isUnfolded && 'rotate-180')}
                            />
                        </button>
                        {canPlan && isToCome && !isNotGoing ? (
                            // On the row, so moving a set doesn't mean unfolding it (agreed 2026-12-26).
                            <>
                                <button
                                    type="button"
                                    aria-label={`Move ${set.name} up`}
                                    disabled={!canMoveUp}
                                    onClick={() => move(index, -1)}
                                    className={moveButton}
                                >
                                    <ArrowUpIcon className="size-5" aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    aria-label={`Move ${set.name} down`}
                                    disabled={!canMoveDown}
                                    onClick={() => move(index, 1)}
                                    className={moveButton}
                                >
                                    <ArrowDownIcon className="size-5" aria-hidden="true" />
                                </button>
                            </>
                        ) : null}
                    </span>
                </div>
                {isInPlace ? <div className="border-t border-rule px-3 pb-2">{inPlace?.content}</div> : null}
                {isUnfolded ? (
                    <Unfolded
                        sheet={sheet}
                        id={`unfolded-${set.id}`}
                        set={set}
                        isActive={isActive}
                        isLive={isLive}
                        isIndented={showsTimes}
                        needs={needs}
                        tools={tools}
                        aimAt={
                            canAim && isActive && aimingSetId === set.id ? (
                                <AimAt set={set} suggested={timing?.starts_at ?? null} onAim={(aimedAt) => aim(set, aimedAt)} />
                            ) : null
                        }
                    />
                ) : null}
            </li>
        );
    };

    return (
        <>
            {/* One list, in running order; the section names are for the eye only. */}
            <ol aria-label="Running order" className="flex flex-col gap-1.5">
                {freeJamOn ? (
                    <>
                        <li role="presentation" aria-hidden="true" className="flex min-h-9 items-end pb-0.5 text-body font-bold text-desk-muted">
                            Now
                        </li>
                        <li className="paper flex min-h-15 items-center gap-2.5 rounded-[4px] py-2 pr-1.5 pl-2.5 text-body">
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
                {sections.flatMap(({ label, rows }) => {
                    const isPast = label === 'Played' || label === 'Skipped';
                    const extras =
                        label === 'To play'
                            ? [
                                  ...(afterToCome
                                      ? [
                                            <li key="after-to-come" className="flex flex-col">
                                                {afterToCome}
                                            </li>,
                                        ]
                                      : []),
                              ]
                            : [];

                    if (foldsPast && isPast) {
                        const isOpen = openPast.includes(label);

                        return rows.length === 0
                            ? []
                            : [
                                  <li key={label} className="mt-1 border-t border-desk-ink/25">
                                      <button
                                          type="button"
                                          aria-expanded={isOpen}
                                          aria-label={`${label} · ${rows.length}`}
                                          onClick={() => setOpenPast(isOpen ? openPast.filter((each) => each !== label) : [...openPast, label])}
                                          className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-body font-bold text-desk-ink focus-visible:outline-2 focus-visible:outline-desk-ink"
                                      >
                                          {label}
                                          <span className="font-normal text-desk-muted">
                                              {rows.length}
                                              <ChevronDownIcon
                                                  className={cn(
                                                      'ml-0.5 inline size-5 align-[-4px] transition-transform motion-reduce:transition-none',
                                                      isOpen && 'rotate-180',
                                                  )}
                                                  aria-hidden="true"
                                              />
                                          </span>
                                      </button>
                                  </li>,
                                  ...(isOpen ? rows.map(row) : []),
                              ];
                    }

                    if (rows.length === 0) {
                        return label === 'To play' && extras.length > 0
                            ? [
                                  <li
                                      key={label}
                                      role="presentation"
                                      className="mt-2 flex min-h-9 items-end pb-0.5 text-body font-bold text-desk-muted first:mt-0"
                                  >
                                      <span aria-hidden="true">{label}</span>
                                  </li>,
                                  ...extras,
                              ]
                            : [];
                    }

                    return [
                        // Desk headings between paper rows, as on every other page (agreed 2026-12-26).
                        <li
                            key={label}
                            role="presentation"
                            className="mt-2 flex min-h-9 items-end justify-between gap-3 pb-0.5 text-body font-bold text-desk-muted first:mt-0"
                        >
                            <span aria-hidden="true">{label === `Not ${word}` ? `${label} · ${rows.length}` : label}</span>
                            {label === 'To play' && hasTimes ? (
                                <span className="text-detail font-normal">{isLive ? 'Times are estimates' : 'Times if we start on time'}</span>
                            ) : null}
                        </li>,
                        ...rows.map(row),
                        ...extras,
                    ];
                })}
            </ol>
            {showsFinish ? <FinishLine sheet={sheet} /> : null}
        </>
    );
}

/** "Finishes about 23:40", with what's spare or over, under the running order. */
export function FinishLine({ sheet }: { sheet: JamSheet }) {
    const finish = sheet.timings && seesEstimates(sheet) ? finishInWords(sheet.timings) : null;
    const canArrange = sheet.abilities.arrange;

    return (
        <>
            {finish ? (
                <div className="mt-3 border-t border-desk-ink/25 pt-2 text-detail text-desk-muted">
                    <p className="flex justify-between gap-3 font-semibold">
                        <span>{finish.finishes}</span>
                        {finish.spare ? <span className={finish.isOver ? 'text-desk-action' : undefined}>{finish.spare}</span> : null}
                    </p>
                    {finish.isOver && canArrange ? (
                        <p className="mt-1 opacity-80">
                            Take a set or a few songs off to finish by {sheet.end_time?.startsWith('00:00') ? 'midnight' : sheet.end_time}.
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
/** A set's detail line ("2 songs · 25 min"), which catches the eye when the night's sums change it. */
const factIcon = 'size-4 flex-none text-muted';

const factIcons: Partial<Record<SetFact['kind'], typeof UserIcon>> = { songs: MusicalNoteIcon, changes: ArrowsRightLeftIcon };

function ChangingDetail({ facts }: { facts: SetFact[] }) {
    const flash = useFlashOnChange<HTMLSpanElement>(facts.map((fact) => fact.words).join(' · '));

    return (
        <span ref={flash} className="flex flex-wrap items-center gap-x-3 text-detail opacity-85">
            {facts.map((fact, index) => {
                const Icon = factIcons[fact.kind];

                return (
                    <span key={fact.kind} className="flex items-center gap-1">
                        {/* Read out with the dots the row used to show. */}
                        {index > 0 ? <span className="sr-only"> · </span> : null}
                        {Icon ? <Icon className={factIcon} aria-hidden="true" /> : null}
                        {fact.words}
                    </span>
                );
            })}
        </span>
    );
}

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
    const flash = useFlashOnChange<HTMLSpanElement>(
        timing ? `${timing.starts_at}|${timing.minutes}|${timing.aimed_at}|${timing.minutes_off_aim}` : `${state}|${place}|${aimedAt}`,
    );

    if (!timing) {
        return (
            <span ref={flash} className="w-12 shrink-0 self-start pt-0.5 leading-tight">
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
        <span ref={flash} className="w-12 shrink-0 self-start pt-0.5 leading-tight tabular-nums">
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
                <span className={cn('mt-0.5 block text-tag', isFarOff ? 'font-bold text-action-ink' : 'opacity-75')}>aim {timing.aimed_at}</span>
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
                <FiveMinuteTime
                    label="Aim at"
                    value={time}
                    onChange={setTime}
                    selectClassName="border border-line bg-surface text-input text-ink focus-visible:outline-2 focus-visible:outline-ink"
                />
            </span>
            <button type="submit" className={paperWord} disabled={time === '' || time === set.aimed_at}>
                Save
            </button>
            {set.aimed_at !== null ? (
                <button type="button" className={paperWord} onClick={() => onAim(null)}>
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
    onStart,
    onName,
    onEnd,
}: {
    freeJam: { name: string | null; since: string };
    upFirst: SheetSet | null;
    canRun: boolean;
    onStart: (set: SheetSet) => void;
    onName: (name: string | null) => void;
    onEnd: () => void;
}) {
    const [isNaming, setIsNaming] = useState(false);
    const [typed, setTyped] = useState(freeJam.name ?? '');

    return (
        <>
            <div>
                <p className="flex items-center gap-1.5 text-tag opacity-85">
                    <Dot />
                    Now
                </p>
                <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-title">
                    {freeJamName(freeJam)}
                    <span className="font-sans text-body font-normal opacity-80">since {freeJamSince(freeJam)}</span>
                </p>
            </div>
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
 * A set unfolded in place in the running order: its tools as plain words, then its songs (still to
 * come, or all of them once it's played or skipped) with who's on them in plain words, and what it
 * needs. Who's on isn't part notes here, so nothing looks like it changes who plays: that's the sheet.
 */
function Unfolded({
    sheet,
    id,
    set,
    isActive,
    isLive,
    isIndented,
    needs,
    tools,
    aimAt,
}: {
    sheet: JamSheet;
    id: string;
    set: SheetSet;
    isActive: boolean;
    isLive: boolean;
    /** Under the set's name, past the time column (the host and admins only). */
    isIndented: boolean;
    needs: SetNeeds | null;
    tools: ReactNode[];
    aimAt: ReactNode;
}) {
    // Skipped songs stay in view (agreed 2026-12-25): they can come back later in the night.
    const songs = isActive ? set.songs.filter((song) => song.played_at === null) : set.songs;

    return (
        <div id={id} className={cn('-mt-0.5 rounded-b-[3px] pr-2.5 pb-2.5', isIndented ? 'pl-[4.25rem]' : 'pl-2.5')}>
            {/* With the set's details, before its tools and songs, amber as something to act on (agreed 2026-12-27). */}
            {needs ? <ToCallOut setName={set.name} needs={needs} className="mb-1 bg-action-soft text-action-ink" word={goingWord(sheet)} /> : null}
            {tools.length > 0 || aimAt ? (
                <div role="group" aria-label={`${set.name}: tools`} className="flex flex-col gap-1 border-b border-ink/20 pt-1 pb-1.5">
                    {tools.length > 0 ? <div className="flex flex-wrap gap-x-3">{tools}</div> : null}
                    {aimAt}
                </div>
            ) : null}
            {songs.length === 0 ? <p className="py-2 text-detail opacity-75">No songs left</p> : null}
            <ul aria-label={`Songs in ${set.name}`}>
                {songs.map((song) => (
                    <li key={song.id} className="border-t border-ink/15 py-1.5 first:border-t-0">
                        <RunSheetSong
                            sheet={sheet}
                            set={set}
                            song={song}
                            summary={<WhoPlaysInWords song={song} isLive={isLive && isActive} word={goingWord(sheet)} />}
                        />
                    </li>
                ))}
            </ul>
        </div>
    );
}

function hasNeeds(needs: SetNeeds): boolean {
    return needs.notComing.length + needs.notInYet.length + needs.open.length > 0;
}
