import { ChevronRightIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { LiveSheetProvider } from './liveSheet';
import { goToSetEvent, NowStrip, primary, RunningOrderList, useNight, yourTurnShort } from './NowStrip';
import { jamQueryOptions, jamsQueryOptions, type JamSheet, type JamSummary } from './queries';
import { liveInWords } from './tonight';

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
        <span className="size-2.5 flex-none rounded-full bg-emerald-400 ring-3 ring-emerald-400/25 motion-safe:animate-pulse" aria-hidden="true" />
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
        'flex min-h-11 items-center gap-2 rounded-full bg-live py-1.5 pr-1.5 pl-3.5 text-body text-live-ink shadow-[0_6px_18px_rgba(0,0,0,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink',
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
 * The pill once the sheet is in: whoever can move the jam on gets Next → (or Start → when
 * nothing's on) beside the words, as the slim bar had (agreed 2026-12-24); everyone else sees
 * when they're up ("You: next").
 */
function SheetPill({ sheet, className, chevron, onOpen }: { sheet: JamSheet; className: string; chevron: ReactNode; onOpen: () => void }) {
    const { now, upFirst, turn, moveOn, startSet } = useNight(sheet);
    const live = liveInWords(sheet);
    const canMoveOn = sheet.abilities.move_on;
    const action =
        canMoveOn && now ? (
            <button type="button" className={cn(primary, 'min-h-9 shrink-0 rounded-full px-3 text-detail')} onClick={() => moveOn('next')}>
                Next →
            </button>
        ) : canMoveOn && upFirst ? (
            <button type="button" className={cn(primary, 'min-h-9 shrink-0 rounded-full px-3 text-detail')} onClick={() => startSet(upFirst)}>
                Start →
            </button>
        ) : turn ? (
            <span className="shrink-0 rounded-full bg-you-soft px-2 py-0.5 text-tag text-you-ink">{yourTurnShort(turn.songsAway)}</span>
        ) : null;

    return (
        <div className={cn(className, 'pl-0')}>
            <button
                type="button"
                aria-label={`Live: ${live.words}. Open the running order`}
                onClick={onOpen}
                className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-full pl-3.5 text-left focus-visible:outline-2 focus-visible:outline-live-ink"
            >
                <Dot isOn={live.isOn} />
                <span className="min-w-0 flex-1 truncate">
                    <b className="font-semibold">Live</b> · {live.words}
                </span>
                {action ? null : chevron}
            </button>
            {action}
        </div>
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
        closeRef.current?.focus();

        return () => {
            document.body.style.overflow = overflow;
            before?.focus?.();
        };
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const status = sheet.status === 'in_session' ? 'on now' : sheet.status === 'finished' ? 'finished' : `goes live at ${sheet.tonight?.goes_live_at ?? ''}`;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Running order"
            className="fixed inset-0 z-40 flex flex-col bg-live text-live-ink motion-safe:animate-[view-up_180ms_ease-out]"
        >
            <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 lg:max-w-5xl pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
                <div className="min-w-0 flex-1 leading-tight">
                    <h2 className="text-heading">Running order</h2>
                    <p className="truncate text-detail opacity-80">
                        {sheet.name} · {status}
                    </p>
                </div>
                <button
                    ref={closeRef}
                    type="button"
                    aria-label="Close the running order"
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
                    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6">
                        <div className="lg:sticky lg:top-0">
                            <NowStrip sheet={sheet} isInView />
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

function Scroller({ children }: { children: ReactNode }) {
    return (
        <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl px-1 lg:max-w-5xl lg:px-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</div>
        </div>
    );
}
