import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { meQueryOptions } from '@/features/auth/queries';
import { cornerAction } from '@/components/CornerAction';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { LiveSheetProvider } from './liveSheet';
import { FinishLine, goToSetEvent, NowStrip, primary, RunningOrderList, useNight } from './NowStrip';
import { FinishJam } from './FinishJam';
import { FreeJamOnStage } from './FreeJam';
import { OnNowSet, PeopleMissing, useTickOff } from './RunSheet';
import { NewSetSongs, RunSheetNewSet } from './RunSheetNewSet';
import { hereCountInWords, WhosHere } from './WhosHere';
import { jamQueryOptions, jamsQueryOptions, type JamSheet, type JamSummary } from './queries';
import {
    liveInWords,
    notGoingToPlay,
    notInYetTonight,
    opensRunSheet,
    seesRunningOrder,
    seesEstimates,
    songStartsAt,
    tonightBySet,
    yourTurnInWords,
    isFreeJam,
} from './tonight';

/**
 * One Live button on every page (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/7wEkUnNFy3b23t3DErJVwT): while a jam is on, a pill above the bottom
 * nav on a phone, or in the top bar, opens the running order full screen. The open view is the
 * `live` search parameter, so the phone's back gesture closes it and you land where you were.
 */
export function useLiveJams(): JamSummary[] {
    // Every minute, so a jam going live shows up without a reload.
    const { data } = useQuery({ ...jamsQueryOptions(), refetchInterval: 60_000 });

    return (data?.jams ?? []).filter((jam) => jam.status === 'in_session');
}

/**
 * Members' Live goes to the live jam's page, at the top where the Now strip is (agreed 2026-12-27,
 * mock-up https://claude.ai/artifact/XNVL9gKpKXubzX99QX6zLy): the run sheet is for the host and admins.
 */
export function useGoToLiveJam(): (jamId: number, replace?: boolean) => void {
    const navigate = useNavigate();

    return (jamId, replace = false) =>
        void navigate({ to: '/jams/$jamId', params: { jamId }, search: {} as never, replace }).then(() => window.scrollTo({ top: 0 }));
}

/** Opens the full-screen run sheet for a jam, as a step back can undo. */
export function useOpenRunningOrder(): (jamId: number) => void {
    const navigate = useNavigate();

    return (jamId) =>
        void navigate({
            to: '.',
            search: ((previous: Record<string, unknown>) => ({ ...previous, live: jamId })) as never,
            state: ((previous: Record<string, unknown>) => ({ ...previous, isLiveOpenedHere: true })) as never,
        });
}

function Dot({ isOn }: { isOn: boolean }) {
    return isOn ? (
        <span className="size-2.5 flex-none rounded-full bg-on-air ring-3 ring-on-air/25" aria-hidden="true" />
    ) : (
        <span className="size-2.5 flex-none rounded-full border-2 border-desk-ink/60" aria-hidden="true" />
    );
}

/**
 * The Live control (agreed 2026-12-26, mock-up https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV):
 * the corner control's live kind, "● Live" for everyone, with a tag when you're up ("up next").
 * The same on a phone and in the wide top bar. It opens the run sheet for the host and admins, and
 * takes everyone else to the live jam's page. With two jams on at once (rare), it goes to the Jams list.
 */
export function LiveCorner({ jams, className }: { jams: JamSummary[]; className?: string }) {
    const only = jams.length === 1 ? jams[0] : undefined;
    const { data: sheet } = useQuery({ ...jamQueryOptions(only?.id ?? 0), enabled: only !== undefined });
    const openRunSheet = useOpenRunningOrder();
    const goToLiveJam = useGoToLiveJam();
    const open = (jamId: number) => (sheet && !opensRunSheet(sheet) ? goToLiveJam(jamId) : openRunSheet(jamId));
    const style = cn(cornerAction, className);

    if (jams.length > 1) {
        return (
            <Link to="/jams" aria-label={`Live: ${jams.length} jams on`} className={style}>
                <Dot isOn />
                Live
                <TurnTag>{jams.length}</TurnTag>
            </Link>
        );
    }

    if (!only) {
        return null;
    }

    return sheet ? (
        <SheetCorner sheet={sheet} className={style} onOpen={() => open(only.id)} />
    ) : (
        <button type="button" aria-label={`Live: ${only.name}. Open`} onClick={() => open(only.id)} className={style}>
            <Dot isOn />
            Live
        </button>
    );
}

/** Where the control goes: the run sheet for the host and admins, the live jam's page for everyone else. */
function opensWords(sheet: JamSheet): string {
    return opensRunSheet(sheet) ? 'Open the run sheet' : 'Go to the jam';
}

/** "you're on", "up next", "3 songs away": the tag when you're up ("next" alone was vague, 2026-12-26). */
export function turnTag(songsAway: number): string {
    return songsAway === 0 ? "you're on" : songsAway === 1 ? 'up next' : `${songsAway} songs away`;
}

function TurnTag({ children }: { children: ReactNode }) {
    return (
        <span data-theme="night" className="rounded-full bg-you-soft px-2 text-tag leading-5 font-bold text-you-ink">
            {children}
        </span>
    );
}

function SheetCorner({ sheet, className, onOpen }: { sheet: JamSheet; className: string; onOpen: () => void }) {
    const { turn } = useNight(sheet);
    const live = liveInWords(sheet);
    const yours = turn ? `, you're on ${turn.songsAway === 0 ? 'now' : turn.songsAway === 1 ? 'next' : `in ${turn.songsAway} songs`}` : '';

    return (
        <button type="button" aria-label={`Live: ${live.words}${yours}. ${opensWords(sheet)}`} onClick={onOpen} className={className}>
            <Dot isOn={live.isOn} />
            Live
            {turn ? <TurnTag>{turnTag(turn.songsAway)}</TurnTag> : null}
        </button>
    );
}

/** Shows the full-screen running order while the `live` search parameter names a jam. */
export function LiveLayer() {
    const search = useSearch({ strict: false }) as { live?: unknown };
    const jamId = typeof search.live === 'number' ? search.live : Number(search.live);

    return Number.isInteger(jamId) && jamId > 0 ? <OpenRunningOrder jamId={jamId} /> : null;
}

function OpenRunningOrder({ jamId }: { jamId: number }) {
    const router = useRouter();
    const navigate = useNavigate();
    const matchRoute = useMatchRoute();
    const { data: sheet } = useQuery(jamQueryOptions(jamId));
    const { data: me } = useQuery(meQueryOptions());
    // On the jam's own page its sheet already listens for changes; anywhere else, this view does.
    const isOnItsPage = matchRoute({ to: '/jams/$jamId', params: { jamId } }) !== false;

    const close = () => {
        const state = router.state.location.state as unknown as Record<string, unknown>;

        if (state.isLiveOpenedHere === true) {
            router.history.back();
        } else {
            void navigate({ search: (({ live: _live, ...rest }: Record<string, unknown>) => rest) as never, replace: true });
        }
    };

    const goToSet = (setId: number) => {
        void navigate({ to: '/jams/$jamId', params: { jamId }, search: {} as never, replace: true }).then(() => scrollToSet(jamId, setId));
    };

    if (!sheet || !opensRunSheet(sheet)) {
        return sheet ? <GoToLiveJam jamId={jamId} /> : null;
    }

    const view = <RunningOrderView sheet={asNight(sheet)} onClose={close} onGoToSet={goToSet} />;

    return isOnItsPage ? (
        view
    ) : (
        <LiveSheetProvider jamId={jamId} me={me ? { id: me.id, name: me.name } : undefined}>
            {view}
        </LiveSheetProvider>
    );
}

/**
 * Before the jam's day the host and admins plan with the same run sheet (user decision 2027-01-01):
 * the sheet's `plan` stands in for `tonight`, which stays empty so the jam page looks as it did.
 */
export function asNight(sheet: JamSheet): JamSheet {
    return sheet.tonight === null && sheet.plan !== null ? { ...sheet, tonight: sheet.plan } : sheet;
}

/** Members who reach the run sheet's address (an old link, or before the sheet loaded) go to the jam page instead. */
function GoToLiveJam({ jamId }: { jamId: number }) {
    const goToLiveJam = useGoToLiveJam();

    useEffect(() => goToLiveJam(jamId, true), [jamId]); // eslint-disable-line react-hooks/exhaustive-deps

    return null;
}

/** Asks the jam's sheet to unfold and show a set, waiting a moment for it to draw. */
function scrollToSet(jamId: number, setId: number, triesLeft = 20) {
    const asked = new CustomEvent(goToSetEvent, { detail: { jamId, setId }, cancelable: true });
    window.dispatchEvent(asked);

    if (!asked.defaultPrevented && triesLeft > 0) {
        window.setTimeout(() => scrollToSet(jamId, setId, triesLeft - 1), 50);
    }
}

/**
 * The running order full screen: what's on and moving on at the top, then every set. It slides
 * up over the page; ✕, Escape and back close it. Nothing pops up inside it.
 */
export function RunningOrderView({ sheet, onClose, onGoToSet }: { sheet: JamSheet; onClose: () => void; onGoToSet?: (setId: number) => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    const [newSetId, setNewSetId] = useState<number | null>(null);

    useEffect(() => {
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        // Undo toasts drop to the bottom of the screen while the view covers the nav (agreed 2026-12-24).
        document.documentElement.dataset.liveView = 'open';
        closeRef.current?.focus();

        return () => {
            document.body.style.overflow = overflow;
            delete document.documentElement.dataset.liveView;
            before?.focus?.();
        };
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const status =
        sheet.status === 'in_session'
            ? 'on now'
            : sheet.status === 'finished'
              ? 'finished'
              : `${sheet.plan !== null ? `${jamDate(sheet.starts_on)} · ` : ''}starts at ${sheet.tonight?.goes_live_at ?? ''}`;
    // The host and admins (who arrange it) run the night from it; everyone else follows along (agreed 2026-12-25).
    const title = 'Run sheet';

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            // The desk, like every other page: a title, Close, desk headings and paper (agreed 2026-12-26, option A of
            // https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV). Navy is only the band on the set on stage.
            className="fixed inset-0 z-40 flex flex-col bg-desk text-desk-ink motion-safe:animate-[view-up_180ms_ease-out]"
        >
            <div className="mx-auto flex w-full max-w-2xl items-start gap-3 px-4 lg:max-w-5xl pt-[max(1rem,env(safe-area-inset-top))] pb-2">
                <div className="min-w-0 flex-1">
                    <h2 className="text-title">{title}</h2>
                    <p className="flex items-center gap-1.5 truncate text-detail font-semibold text-desk-muted">
                        {sheet.status === 'in_session' ? <span className="size-2 flex-none rounded-full bg-on-air" aria-hidden="true" /> : null}
                        {sheet.name} · {status}
                    </p>
                </div>
                <button
                    ref={closeRef}
                    type="button"
                    aria-label={`Close the ${title.toLowerCase()}`}
                    onClick={onClose}
                    className="mt-1 -mr-1 min-h-11 flex-none rounded-[3px] px-1 text-body font-semibold underline decoration-desk-ink/45 underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink"
                >
                    Close
                </button>
            </div>
            {sheet.tonight === null ? null : <JumpTo sheet={sheet} />}
            <Scroller>
                {sheet.tonight === null ? (
                    <p className="px-3 py-4 text-body">{sheet.name} isn’t on tonight.</p>
                ) : (
                    // Stage, Order, People, then finishing (agreed 2026-12-27, mock-up
                    // https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v). On wide screens the stage and
                    // People sit on the left and the order on the right, so who's missing is beside what's coming.
                    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-x-6">
                        {/* Two columns on wide screens; on a phone they interleave: stage, order, people, finishing. */}
                        <div className="contents lg:flex lg:flex-col lg:gap-4">
                            <section id={jumpIds.stage} aria-label="Stage" className="order-1 scroll-mt-2 lg:order-none">
                                <OnStage sheet={sheet} onGoToSet={onGoToSet} />
                            </section>
                            <RunSheetPeople sheet={sheet} />
                        </div>
                        {/* Whoever's on stage ticks their set off here, without the order (user decision 2027-01-01). */}
                        {!seesRunningOrder(sheet) ? null : (
                            <div className="contents lg:flex lg:flex-col lg:gap-4">
                                <section id={jumpIds.order} aria-label="Order" className="order-2 flex scroll-mt-2 flex-col gap-4 px-3 lg:order-none lg:px-0">
                                    <RunningOrderList
                                        sheet={sheet}
                                        onGoToSet={onGoToSet}
                                        foldsPast
                                        showsFinish={false}
                                        afterToCome={<RunSheetNewSet sheet={sheet} onStarted={setNewSetId} />}
                                        inPlace={
                                            newSetId === null
                                                ? null
                                                : { setId: newSetId, content: <NewSetSongs sheet={sheet} setId={newSetId} onDone={() => setNewSetId(null)} /> }
                                        }
                                    />
                                </section>
                                <div className="order-4 flex flex-col gap-4 px-3 lg:order-none lg:px-0">
                                    <FinishLine sheet={sheet} />
                                    <FinishJam sheet={sheet} />
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Scroller>
        </div>
    );
}

/**
 * The top of the run sheet. With a song on: the set on now with its songs, a tick circle each, and
 * one big "✓ War Pigs played" for the song on now; ticking the last one ends its turn. Otherwise what
 * the strip says: before it starts, nothing on yet (Start the set), or a free jam.
 */
function OnStage({ sheet, onGoToSet }: { sheet: JamSheet; onGoToSet?: (setId: number) => void }) {
    const { stage, turn, write, offerUndo } = useNight(sheet);
    const tickOff = useTickOff(sheet.id);

    if (!stage) {
        return <NowStrip sheet={sheet} />;
    }

    const { set, song, since } = stage;
    const canPlan = sheet.abilities.plan;
    const canMoveOn = sheet.abilities.move_on;
    const putBack = () => void write({ kind: 'back-on-stage', setId: set.id, since });
    // Finished: it's played as it stands. Off stage: it'll be back later, ticks kept (agreed 2026-12-25).
    const finish = () =>
        void write({ kind: 'finish-set', setId: set.id }).then((answer) => answer && offerUndo({ message: `${set.name} finished`, onUndo: putBack }));
    const takeOff = () => void write({ kind: 'clear-stage' }).then((answer) => answer && offerUndo({ message: `${set.name} off stage`, onUndo: putBack }));
    if (isFreeJam(set)) {
        return (
            <div className="flex flex-col gap-2.5 px-3 lg:px-0">
                <p className="-mb-1 flex min-h-9 items-end pb-0.5 text-body font-bold text-desk-muted" aria-hidden="true">
                    On stage
                </p>
                <FreeJamOnStage
                    sheet={sheet}
                    set={set}
                    since={since}
                    onFinished={() =>
                        void write({ kind: 'finish-set', setId: set.id }).then((answer) => {
                            const ran = answer?.sheet.sets.find((each) => each.id === set.id)?.free_jam?.ran_minutes;

                            if (answer) {
                                offerUndo({ message: ran ? `${set.name} finished · ${ran} min` : `${set.name} finished`, onUndo: putBack });
                            }
                        })
                    }
                    onOffStage={takeOff}
                />
            </div>
        );
    }

    const tools = [
        canMoveOn ? (
            <button key="finished" type="button" className={runSheetWord} onClick={finish}>
                Finished
            </button>
        ) : null,
        canMoveOn ? (
            <button key="off-stage" type="button" className={runSheetWord} onClick={takeOff}>
                Off stage
            </button>
        ) : null,
        canPlan ? (
            <button
                key="skip"
                type="button"
                className={runSheetWord}
                onClick={() =>
                    void write({ kind: 'skip-set', setId: set.id }).then(
                        (answer) => answer && offerUndo({ message: `Skipped ${set.name}`, onUndo: () => void write({ kind: 'bring-back', setId: set.id }) }),
                    )
                }
            >
                Skip
            </button>
        ) : null,
        onGoToSet ? (
            <button key="sheet" type="button" aria-label={`${set.name} on the sheet`} className={cn(runSheetWord, 'gap-0.5')} onClick={() => onGoToSet(set.id)}>
                Sheet
                <ChevronRightIcon className="size-4" aria-hidden="true" />
            </button>
        ) : null,
    ].filter(Boolean);

    return (
        <div className="flex flex-col gap-2.5 px-3 lg:px-0">
            <p className="-mb-1 flex min-h-9 items-end pb-0.5 text-body font-bold text-desk-muted" aria-hidden="true">
                On stage
            </p>
            <OnNowSet sheet={sheet} set={set} song={song} tools={tools}>
                {song && set.abilities.tick_off ? (
                    <button type="button" className={cn(primary, 'mt-2 min-h-12 w-full justify-center text-heading')} onClick={() => tickOff(song)}>
                        ✓ {song.title} played
                    </button>
                ) : null}
                {!song && canMoveOn ? (
                    <button type="button" className={cn(primary, 'mt-2 min-h-12 w-full justify-center text-heading')} onClick={finish}>
                        Finished
                    </button>
                ) : null}
            </OnNowSet>
            {turn ? (
                <p className="rounded-[3px] bg-you-soft px-2.5 py-2 text-body font-semibold text-you-ink">
                    {yourTurnInWords(turn, set.id)}
                    {turn.songsAway > 0 && seesEstimates(sheet) && songStartsAt(sheet, turn.song.id) ? (
                        <span className="font-normal"> · about {songStartsAt(sheet, turn.song.id)}</span>
                    ) : null}
                </p>
            ) : null}
        </div>
    );
}

const jumpIds = { stage: 'run-sheet-stage', order: 'run-sheet-order', people: 'run-sheet-people' };

/**
 * "Stage", "Order · 2", "People · 2 missing" under the title: jumps down the same page, not tabs,
 * so nothing is hidden (agreed 2026-12-27).
 */
function JumpTo({ sheet }: { sheet: JamSheet }) {
    const tonight = tonightBySet(sheet);
    const toCome = sheet.sets.filter((set) => tonight.get(set.id)?.state === 'to_come').length;
    const missing = sheet.status === 'in_session' ? notInYetTonight(sheet).length : 0;
    const jump = (id: string) => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    };
    const pill =
        'inline-flex min-h-9 items-center rounded-full border border-desk-muted/50 px-2.5 text-detail font-semibold text-desk-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink';

    return (
        <nav aria-label="Jump to" className="mx-auto flex w-full max-w-2xl flex-wrap gap-1.5 px-4 pb-2 lg:max-w-5xl">
            <button type="button" className={pill} onClick={() => jump(jumpIds.stage)}>
                Stage
            </button>
            {seesRunningOrder(sheet) ? (
                <button type="button" className={pill} onClick={() => jump(jumpIds.order)}>
                    Order{toCome > 0 ? ` · ${toCome}` : ''}
                </button>
            ) : null}
            {sheet.door !== null || sheet.answers !== null ? (
                <button type="button" className={pill} onClick={() => jump(jumpIds.people)}>
                    People
                    {missing > 0 ? (
                        <>
                            {'\u00a0·\u00a0'}
                            <span className="text-desk-action">{missing} missing</span>
                        </>
                    ) : null}
                </button>
            ) : null}
        </nav>
    );
}

/**
 * Who's here as its own section of the run sheet (agreed 2026-12-27): first, for the host, who's on
 * a song still to come and not here yet (amber: that's what they act on), then here, going and the
 * check-in buttons. Names open their cards, as everywhere.
 */
function RunSheetPeople({ sheet }: { sheet: JamSheet }) {
    const door = sheet.door;

    if (door === null) {
        return sheet.answers ? <PeopleBeforeCheckIn sheet={sheet} answers={sheet.answers} /> : null;
    }

    const missing = sheet.abilities.arrange && sheet.status === 'in_session' ? notInYetTonight(sheet) : [];

    return (
        <section id={jumpIds.people} aria-label="Who's here" className="order-3 flex scroll-mt-2 flex-col gap-2.5 px-3 lg:order-none lg:px-0">
            <p className="-mb-1 flex min-h-9 items-end justify-between gap-3 pb-0.5 text-body font-bold text-desk-muted" aria-hidden="true">
                Who's here
                <span className="text-detail font-normal">{hereCountInWords(door)}</span>
            </p>
            <div className="paper flex flex-col gap-3 rounded-[4px] px-3 py-3">
                {missing.length > 0 ? (
                    <PeopleMissing
                        heading={`On songs to play, not here yet · ${missing.length}`}
                        people={missing}
                        className="rounded-[3px] bg-action-soft px-2.5 py-2 text-action-ink"
                    />
                ) : null}
                <WhosHere sheet={sheet} isAlwaysOpen />
            </div>
        </section>
    );
}

/**
 * People before check-in opens (user decision 2027-01-01, mock-up
 * https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ): who said what, for planning the order. Set
 * runners who haven't said come first (amber: they matter most to the order), then who isn't going
 * with their parts (red), then going and maybe by name. Who's here takes over once check-in opens.
 */
function PeopleBeforeCheckIn({ sheet, answers }: { sheet: JamSheet; answers: NonNullable<JamSheet['answers']> }) {
    const tonight = tonightBySet(sheet);
    const unsaid = (sheet.timings?.sets ?? [])
        .filter((timing) => timing.owner === 'expected' && ['on_now', 'to_come'].includes(tonight.get(timing.set_id)?.state ?? ''))
        .flatMap((timing) => {
            const set = sheet.sets.find((each) => each.id === timing.set_id);

            return set ? [{ name: set.owner.name, set: set.name }] : [];
        });
    const notGoing = notGoingToPlay(sheet);
    const names = (people: { name: string }[]) => people.map((person) => person.name).join(', ');

    return (
        <section id={jumpIds.people} aria-label="People" className="order-3 flex scroll-mt-2 flex-col gap-2.5 px-3 lg:order-none lg:px-0">
            <p className="-mb-1 flex min-h-9 items-end pb-0.5 text-body font-bold text-desk-muted" aria-hidden="true">
                People
            </p>
            <div className="paper flex flex-col gap-3 rounded-[4px] px-3 py-3">
                {unsaid.length > 0 ? (
                    <div className="rounded-[3px] bg-action-soft px-2.5 py-2 text-action-ink">
                        <p className="mb-1 text-tag font-extrabold tracking-[0.1em] uppercase">Running a set, hasn’t said · {unsaid.length}</p>
                        <ul aria-label="Running a set, hasn’t said" className="flex flex-col gap-1">
                            {unsaid.map((each) => (
                                <li key={`${each.name}-${each.set}`}>
                                    <b className="font-bold">{each.name}</b> · {each.set}
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : null}
                {notGoing.length > 0 ? (
                    <PeopleMissing
                        heading={`Not going · ${notGoing.length}`}
                        people={notGoing}
                        className="rounded-[3px] bg-problem-soft px-2.5 py-2 text-problem-ink"
                    />
                ) : null}
                <div>
                    <p className="text-tag font-extrabold tracking-[0.1em] uppercase">Going · {answers.going.length}</p>
                    <p className="text-body">{answers.going.length > 0 ? names(answers.going) : 'Nobody yet'}</p>
                </div>
                {answers.maybe.length > 0 ? (
                    <div>
                        <p className="text-tag font-extrabold tracking-[0.1em] uppercase">Maybe · {answers.maybe.length}</p>
                        <p className="text-body">{names(answers.maybe)}</p>
                    </div>
                ) : null}
            </div>
        </section>
    );
}

const runSheetWord =
    'inline-flex min-h-10 items-center px-1 text-body font-semibold text-ink underline decoration-ink/40 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function Scroller({ children }: { children: ReactNode }) {
    return (
        <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-1 lg:max-w-5xl lg:px-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</div>
        </div>
    );
}
