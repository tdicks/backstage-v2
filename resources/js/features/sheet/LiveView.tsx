import { ChevronRightIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { LiveSheetProvider } from './liveSheet';
import { goToSetEvent, NowStrip, primary, RunningOrderList, useNight, yourTurnShort } from './NowStrip';
import { OnNowSet, useTickOff } from './RunSheet';
import { jamQueryOptions, jamsQueryOptions, type JamSheet, type JamSummary } from './queries';
import { liveInWords, seesEstimates, songStartsAt, yourTurnInWords } from './tonight';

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

/** Opens the full-screen running order for a jam, as a step back can undo. */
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
        <span className="size-2.5 flex-none rounded-full border-2 border-live-ink/60" aria-hidden="true" />
    );
}

/** The pill: "● Live · Black Dog · Opener ›". With two jams on at once (rare), it goes to the Jams list instead. */
export function LivePill({ jams, className }: { jams: JamSummary[]; className?: string }) {
    const only = jams.length === 1 ? jams[0] : undefined;
    const { data: sheet } = useQuery({ ...jamQueryOptions(only?.id ?? 0), enabled: only !== undefined });
    const open = useOpenRunningOrder();
    const style = cn(
        'flex min-h-11 items-center gap-2 rounded-full bg-live py-1.5 pr-1.5 pl-3.5 text-body text-live-ink shadow-[0_6px_18px_rgba(0,0,0,0.35)] ring-1 ring-live-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink',
        className,
    );
    const chevron = (
        <span className="inline-grid size-7 flex-none place-items-center rounded-full border border-live-ink/45" aria-hidden="true">
            <ChevronRightIcon className="size-4" />
        </span>
    );

    if (jams.length > 1) {
        return (
            <Link to="/jams" className={style}>
                <Dot isOn />
                <span className="min-w-0 flex-1 truncate">
                    <b className="font-semibold">Live</b> · {jams.length} jams on
                </span>
                {chevron}
            </Link>
        );
    }

    if (!only) {
        return null;
    }

    if (!sheet) {
        return (
            <button type="button" aria-label={`Live: ${only.name}. Open the running order`} onClick={() => open(only.id)} className={style}>
                <Dot isOn />
                <span className="min-w-0 flex-1 truncate text-left">
                    <b className="font-semibold">Live</b> · {only.name}
                </span>
                {chevron}
            </button>
        );
    }

    return <SheetPill sheet={sheet} className={style} chevron={chevron} onOpen={() => open(only.id)} />;
}

/**
 * The pill once the sheet is in: what's on, and when you're up ("You: next"). No Next → here:
 * moving the jam on happens in the Now strip or the running order, on purpose (agreed 2026-12-24).
 */
function SheetPill({ sheet, className, chevron, onOpen }: { sheet: JamSheet; className: string; chevron: ReactNode; onOpen: () => void }) {
    const { turn } = useNight(sheet);
    const live = liveInWords(sheet);

    const { label, opens } = buttonWords(sheet);

    return (
        <button type="button" aria-label={`${label}: ${live.words}. ${opens}`} onClick={onOpen} className={className}>
            <Dot isOn={live.isOn} />
            <span className="min-w-0 flex-1 truncate text-left">
                <b className="font-semibold">{label}</b> · {live.words}
            </span>
            {turn ? (
                <span data-theme="night" className="shrink-0 rounded-full bg-you-soft px-2 py-0.5 text-tag text-you-ink">
                    {yourTurnShort(turn.songsAway)}
                </span>
            ) : (
                chevron
            )}
        </button>
    );
}

/**
 * The host and admins' button says Run sheet, as the view it opens does (agreed 2026-12-25);
 * everyone else's says Live and opens the running order.
 */
function buttonWords(sheet: JamSheet): { label: string; opens: string } {
    return sheet.abilities.arrange ? { label: 'Run sheet', opens: 'Open the run sheet' } : { label: 'Live', opens: 'Open the running order' };
}

/** "next", "now", "2": the badge's tag when you're up. */
function turnTag(songsAway: number): string {
    return songsAway === 0 ? 'now' : songsAway === 1 ? 'next' : String(songsAway);
}

function BadgeTag({ children }: { children: ReactNode }) {
    return (
        <span data-theme="night" className="-mr-1 rounded-full bg-you-soft px-2 text-tag leading-5 font-bold tracking-normal text-you-ink normal-case">
            {children}
        </span>
    );
}

/**
 * The Live badge on phones (agreed 2026-12-24, mock-up https://claude.ai/artifact/VG3YgRo1LxGTiYQUtQVkhT,
 * option B): "● LIVE", pinned to the top right so the bottom of the screen stays free for Undo; a
 * page's own corner controls move left of it (roomForLiveBadge). The dot pulses while something's on
 * (still for reduced motion) and is a hollow ring when nothing is; "next", "2" or "now" joins it when
 * you're up. It opens the running order full screen, which says what's playing.
 */
export function LiveBadge({ jams, className }: { jams: JamSummary[]; className?: string }) {
    const only = jams.length === 1 ? jams[0] : undefined;
    const { data: sheet } = useQuery({ ...jamQueryOptions(only?.id ?? 0), enabled: only !== undefined });
    const open = useOpenRunningOrder();
    const style = cn(
        'flex h-9 items-center gap-1.5 rounded-full bg-live px-3 text-tag font-extrabold tracking-[0.08em] text-live-ink uppercase shadow-[0_4px_14px_rgba(0,0,0,0.3)] ring-1 ring-live-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink',
        className,
    );

    if (jams.length > 1) {
        return (
            <Link to="/jams" aria-label={`Live: ${jams.length} jams on`} className={style}>
                <Dot isOn />
                Live
                <BadgeTag>{jams.length}</BadgeTag>
            </Link>
        );
    }

    if (!only) {
        return null;
    }

    return sheet ? (
        <SheetBadge sheet={sheet} className={style} onOpen={() => open(only.id)} />
    ) : (
        <button type="button" aria-label={`Live: ${only.name}. Open the running order`} onClick={() => open(only.id)} className={style}>
            <Dot isOn />
            Live
        </button>
    );
}

function SheetBadge({ sheet, className, onOpen }: { sheet: JamSheet; className: string; onOpen: () => void }) {
    const { turn } = useNight(sheet);
    const live = liveInWords(sheet);
    const yours = turn ? `, you're on ${turn.songsAway === 0 ? 'now' : turn.songsAway === 1 ? 'next' : `in ${turn.songsAway} songs`}` : '';

    const { label, opens } = buttonWords(sheet);

    return (
        <button type="button" aria-label={`${label}: ${live.words}${yours}. ${opens}`} onClick={onOpen} className={className}>
            <Dot isOn={live.isOn} />
            {label}
            {turn ? <BadgeTag>{turnTag(turn.songsAway)}</BadgeTag> : null}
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

    if (!sheet) {
        return null;
    }

    const view = <RunningOrderView sheet={sheet} onClose={close} onGoToSet={goToSet} />;

    return isOnItsPage ? (
        view
    ) : (
        <LiveSheetProvider jamId={jamId} me={me ? { id: me.id, name: me.name } : undefined}>
            {view}
        </LiveSheetProvider>
    );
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

    const status = sheet.status === 'in_session' ? 'on now' : sheet.status === 'finished' ? 'finished' : `goes live at ${sheet.tonight?.goes_live_at ?? ''}`;
    // The host and admins (who arrange it) run the night from it; everyone else follows along (agreed 2026-12-25).
    const title = sheet.abilities.arrange ? 'Run sheet' : 'Running order';

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            data-theme="night"
            className="fixed inset-0 z-40 flex flex-col bg-live text-live-ink motion-safe:animate-[view-up_180ms_ease-out]"
        >
            <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 lg:max-w-5xl pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
                <div className="min-w-0 flex-1 leading-tight">
                    <h2 className="text-heading">{title}</h2>
                    <p className="truncate text-detail opacity-80">
                        {sheet.name} · {status}
                    </p>
                </div>
                <button
                    ref={closeRef}
                    type="button"
                    aria-label={`Close the ${title.toLowerCase()}`}
                    onClick={onClose}
                    className="inline-grid size-11 flex-none place-items-center rounded-[3px] border border-live-ink/45 focus-visible:outline-2 focus-visible:outline-live-ink"
                >
                    <XMarkIcon className="size-5" aria-hidden="true" />
                </button>
            </div>
            <Scroller>
                {sheet.tonight === null ? (
                    <p className="px-3 py-4 text-body">{sheet.name} isn’t on tonight.</p>
                ) : (
                    // Two columns on wide screens: what's on beside the running order, so the list rarely scrolls.
                    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
                        <div className="lg:sticky lg:top-0">
                            <OnStage sheet={sheet} onGoToSet={onGoToSet} />
                        </div>
                        {sheet.sets.length > 0 ? (
                            <div className="px-3 lg:px-0">
                                <RunningOrderList sheet={sheet} onGoToSet={onGoToSet} />
                            </div>
                        ) : null}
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
    const canArrange = sheet.abilities.arrange;
    const canMoveOn = sheet.abilities.move_on;
    const putBack = () => void write({ kind: 'back-on-stage', setId: set.id, since });
    // Finished: it's played as it stands. Off stage: it'll be back later, ticks kept (agreed 2026-12-25).
    const finish = () =>
        void write({ kind: 'finish-set', setId: set.id }).then((answer) => answer && offerUndo({ message: `${set.name} finished`, onUndo: putBack }));
    const takeOff = () => void write({ kind: 'clear-stage' }).then((answer) => answer && offerUndo({ message: `${set.name} off stage`, onUndo: putBack }));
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
        canArrange ? (
            <button
                key="not-tonight"
                type="button"
                className={runSheetWord}
                onClick={() =>
                    void write({ kind: 'skip-set', setId: set.id }).then(
                        (answer) =>
                            answer && offerUndo({ message: `${set.name} not tonight`, onUndo: () => void write({ kind: 'bring-back', setId: set.id }) }),
                    )
                }
            >
                Not tonight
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
            <p className="-mb-1 text-tag tracking-wide uppercase opacity-70" aria-hidden="true">
                On stage
            </p>
            <OnNowSet sheet={sheet} set={set} song={song} tools={tools} />
            {song && set.abilities.tick_off ? (
                <button type="button" className={cn(primary, 'min-h-12 w-full justify-center text-heading')} onClick={() => tickOff(song)}>
                    ✓ {song.title} played
                </button>
            ) : null}
            {!song && canMoveOn ? (
                <button type="button" className={cn(primary, 'min-h-12 w-full justify-center text-heading')} onClick={finish}>
                    Finished
                </button>
            ) : null}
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

const runSheetWord =
    'inline-flex min-h-10 items-center px-1 text-body font-semibold text-live-ink underline decoration-live-ink/50 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-ink';

function Scroller({ children }: { children: ReactNode }) {
    return (
        <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-1 lg:max-w-5xl lg:px-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</div>
        </div>
    );
}
