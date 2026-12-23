import { useQuery } from '@tanstack/react-query';
import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { cameFrom } from '@/components/BackLink';
import { Link } from '@tanstack/react-router';
import { useMemo, useState, type ReactNode } from 'react';
import { StatusBadge } from '@/components/StatusBadge';
import { useUndo } from '@/components/UndoToast';
import { DeskHeading } from '@/components/DeskHeading';
import { Featuring } from '@/components/Featuring';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { ago, jamDate, startTime } from '@/lib/dates';
import { jamQueryOptions, messageOf, useSetAttendance } from '@/features/sheet/queries';
import { GoingLine } from '@/features/sheet/GoingLine';
import { daysAway } from '@/features/sheet/JamHeader';
import { upcoming, yourNextTurn, yourTurnInWords } from '@/features/sheet/tonight';
import { useCheckIn } from '@/features/sheet/WhosHere';
import { useClearSince, useHomeWrite, type Gap, type Home, type NeedsYou } from './queries';

const lower = (text: string) => text.toLowerCase();
const keyOf = (item: NeedsYou) => `${item.kind}:${item.id}`;

/** A heading on the desk above a piece of paper, with an optional link or button on the right. */
const deskLink = 'inline-flex min-h-11 items-center text-sm font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink';

/** The one bold answer on a card, and the other answer as a plain word ("not an ePOS handheld", agreed 2026-12-23). */
const primaryButton =
    'inline-flex min-h-11 items-center rounded-[4px] bg-action px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-45';
const plainButton = 'inline-flex min-h-11 items-center px-2 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-45';

/** Where an ask is, small under it: "Priya's set · Friday jam". */
function where(item: { set: string; jam: string | null }): string {
    return [item.set, item.jam].filter(Boolean).join(' · ');
}

/**
 * Asks waiting on your answer, answered right here with the same words and Undo as the sheet. An
 * answered ask stays in place, in words, until you leave Home, so nothing jumps under your thumb.
 */
function NeedsYouCard({ items }: { items: NeedsYou[] }) {
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();
    const [answered, setAnswered] = useState<Map<string, { item: NeedsYou; text: string; index: number }>>(new Map());

    const shown = useMemo(() => {
        const live = items.map((item) => ({ item, text: answered.get(keyOf(item))?.text ?? null }));
        const liveKeys = new Set(items.map(keyOf));
        const gone = [...answered.values()].filter(({ item }) => !liveKeys.has(keyOf(item))).sort((a, b) => a.index - b.index);

        for (const { item, text, index } of gone) {
            live.splice(Math.min(index, live.length), 0, { item, text });
        }

        return live;
    }, [items, answered]);

    const waiting = shown.filter(({ text }) => text === null).length;

    const mark = (item: NeedsYou, text: string | null) =>
        setAnswered((before) => {
            const next = new Map(before);

            if (text === null) {
                next.delete(keyOf(item));
            } else {
                next.set(keyOf(item), { item, text, index: shown.findIndex((row) => keyOf(row.item) === keyOf(item)) });
            }

            return next;
        });

    const failed = (item: NeedsYou) => (error: unknown) => {
        mark(item, null);
        tell(messageOf(error, "Couldn't send that. Try again."));
    };

    const letHave = (item: NeedsYou) => {
        mark(item, `You let ${item.from} have ${lower(item.part)} on ${item.song}`);
        write.mutate(
            { kind: 'let-have', swapAskId: item.id, jamId: item.jam_id },
            {
                onSuccess: () =>
                    offerUndo({
                        message: `${item.from}'s on ${lower(item.part)} now`,
                        onUndo: () => {
                            mark(item, null);
                            write.mutate(
                                { kind: 'take-back', swapAskId: item.id, jamId: item.jam_id },
                                { onError: (error) => tell(messageOf(error, "Couldn't take it back.")) },
                            );
                        },
                    }),
                onError: failed(item),
            },
        );
    };

    const keep = (item: NeedsYou) => {
        mark(item, `You kept ${lower(item.part)} on ${item.song}`);
        write.mutate(
            { kind: 'keep', swapAskId: item.id, jamId: item.jam_id },
            {
                onSuccess: () =>
                    offerUndo({
                        message: `Kept ${lower(item.part)} on ${item.song}`,
                        onUndo: () => {
                            mark(item, null);
                            write.mutate(
                                { kind: 'ask-again-to-swap', swapAskId: item.id, jamId: item.jam_id },
                                { onError: (error) => tell(messageOf(error, "Couldn't undo that.")) },
                            );
                        },
                    }),
                onError: failed(item),
            },
        );
    };

    const answer = (item: NeedsYou, isIn: boolean) => {
        mark(item, isIn ? `You're on ${lower(item.part)} for ${item.song}` : `Not this time: ${lower(item.part)} on ${item.song}`);
        write.mutate(
            { kind: isIn ? 'in' : 'not-this-time', slotAskId: item.id, jamId: item.jam_id },
            {
                onSuccess: () => tell(isIn ? `You're on ${lower(item.part)} for ${item.song}` : `Not this time: ${lower(item.part)} on ${item.song}`),
                onError: failed(item),
            },
        );
    };

    if (shown.length === 0) {
        return null;
    }

    return (
        <section aria-labelledby="requests">
            {/* A desk heading like the others, so Home's first heading lines up with Jams (agreed 2026-12-21). */}
            <DeskHeading>
                <span id="requests" className="flex items-center gap-2">
                    Requests
                    {waiting > 0 ? <StatusBadge status="needs-you" label={String(waiting)} /> : null}
                </span>
            </DeskHeading>
            <ul className="paper rounded-[4px] px-4 py-1">
                {shown.map(({ item, text }) => (
                    <li key={keyOf(item)} className="border-t border-rule py-2.5 first:border-t-0">
                        {text !== null ? (
                            <p className="text-sm text-muted">{text}</p>
                        ) : (
                            <>
                                <p className="text-[0.95rem]">
                                    {item.kind === 'swap-ask' ? (
                                        <>
                                            <b>{item.from}</b> asked for your {lower(item.part)} on <b>{item.song}</b>
                                        </>
                                    ) : (
                                        <>
                                            <b>{item.from}</b> asked you to play {lower(item.part)} on <b>{item.song}</b>
                                            {item.would_free ? <>. Taking it will free up your {item.would_free} on that song.</> : null}
                                        </>
                                    )}
                                </p>
                                <p className="text-xs text-muted">
                                    {where(item)} ·{' '}
                                    <SheetLink jamId={item.jam_id} setId={item.set_id}>
                                        See the set
                                    </SheetLink>
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    {item.kind === 'swap-ask' ? (
                                        <>
                                            <button type="button" className={primaryButton} onClick={() => letHave(item)}>
                                                Let {item.from} have {item.part.toLowerCase()}
                                            </button>
                                            <button type="button" className={plainButton} onClick={() => keep(item)}>
                                                Keep {item.part.toLowerCase()}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button type="button" className={primaryButton} onClick={() => answer(item, true)}>
                                                I'll play it
                                            </button>
                                            <button type="button" className={plainButton} onClick={() => answer(item, false)}>
                                                Not this time
                                            </button>
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** To the set on its jam's sheet, or a planned set's own page. */
function SheetLink({ jamId, setId, children }: { jamId: number | null; setId: number; children: ReactNode }) {
    const className = 'underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink';

    return jamId === null ? (
        <Link to="/sets/$setId" state={cameFrom('Home')} params={{ setId }} className={className}>
            {children}
        </Link>
    ) : (
        <Link to="/jams/$jamId" state={cameFrom('Home')} params={{ jamId }} hash={`set-${setId}`} className={className}>
            {children}
        </Link>
    );
}

/** How many notifications show before "2 more" (agreed 2026-12-23). */
const NOTICES_SHOWN = 3;

/** A notice with who and what in bold: "**Priya** signed up for **keys** on **Jolene**". */
export function WithBold({ text, bold }: { text: string; bold: readonly string[] }) {
    const words = [...bold].filter((word) => word !== '').sort((a, b) => b.length - a.length);

    if (words.length === 0) {
        return <>{text}</>;
    }

    const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');

    return <>{text.split(pattern).map((piece, index) => (words.includes(piece) ? <b key={index}>{piece}</b> : piece))}</>;
}

/** What changed since you last looked: news that needs no answer. "Clear" marks it all seen. */
function SinceCard({ since }: { since: Home['since'] }) {
    const clear = useClearSince();
    const [isShowingAll, setIsShowingAll] = useState(false);
    const shown = isShowingAll ? since : since.slice(0, NOTICES_SHOWN);
    const more = since.length - shown.length;

    if (since.length === 0) {
        return null;
    }

    return (
        <section aria-labelledby="since">
            <DeskHeading
                action={
                    <button type="button" className={deskLink} onClick={() => clear.mutate()}>
                        Clear
                    </button>
                }
            >
                <span id="since">Notifications</span>
            </DeskHeading>
            <ul className="paper rounded-[4px] px-4 py-1">
                {shown.map((notice) => (
                    <li key={notice.id} className="border-t border-rule py-2 text-sm first:border-t-0">
                        {notice.jam_id !== null ? (
                            <Link
                                to="/jams/$jamId"
                                state={cameFrom('Home')}
                                params={{ jamId: notice.jam_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                <WithBold text={notice.text} bold={notice.bold} />
                            </Link>
                        ) : notice.set_id !== null ? (
                            <Link
                                to="/sets/$setId"
                                state={cameFrom('Home')}
                                params={{ setId: notice.set_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                <WithBold text={notice.text} bold={notice.bold} />
                            </Link>
                        ) : notice.song_id !== null ? (
                            <Link
                                to="/songbook/$songId"
                                state={cameFrom('Home')}
                                params={{ songId: notice.song_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                <WithBold text={notice.text} bold={notice.bold} />
                            </Link>
                        ) : (
                            <WithBold text={notice.text} bold={notice.bold} />
                        )}
                        <span className="ml-1.5 text-xs text-muted">{ago(notice.created_at)}</span>
                    </li>
                ))}
                {more > 0 ? (
                    <li className="border-t border-rule">
                        <button
                            type="button"
                            onClick={() => setIsShowingAll(true)}
                            className="min-h-10 text-sm font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            {more} more
                        </button>
                    </li>
                ) : null}
            </ul>
        </section>
    );
}

/** "I'm here" on the day, one tap from opening the app (agreed 2026-12-20). */
function ImHere({ jam }: { jam: NonNullable<Home['next_jam']> }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(jam.id, tell);

    return (
        <button
            type="button"
            className={primaryButton}
            onClick={() =>
                checkIn.mutate(
                    { kind: 'you-in' },
                    {
                        onSuccess: () => offerUndo({ message: `You’re checked in at ${jam.name}`, onUndo: () => checkIn.mutate({ kind: 'you-out' }) }),
                    },
                )
            }
        >
            I’m here
        </button>
    );
}

/** Once you're here on the night: when you're next up, in the Now strip's words. */
function NextForYou({ jamId }: { jamId: number }) {
    const { data: sheet } = useQuery(jamQueryOptions(jamId));

    if (!sheet) {
        return null;
    }

    const list = upcoming(sheet);
    const turn = yourNextTurn(list);

    return turn ? (
        <p className="border-t border-rule py-2.5 text-sm">
            <span className="block text-xs font-bold tracking-wide text-you-ink uppercase">Next for you</span>
            {yourTurnInWords(turn, list[0]?.set.id)}
        </p>
    ) : null;
}

const jamStatusWords = (jam: NonNullable<Home['next_jam']>) =>
    jam.status === 'in_session'
        ? { label: 'On now', dot: 'bg-emerald-500' }
        : jam.is_taking_names
          ? { label: 'Sign-ups open', dot: 'bg-action' }
          : { label: 'Sign-ups closed', dot: 'bg-muted' };

/**
 * Your next jam as the top of its sheet in miniature (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/CehhCLdfr4hzKLu2YUUbrW): where it stands, its name, when and where, and
 * the same going line. Your songs live on its sheet: "You’re on 4 songs ›" opens it on "You’re on".
 * On the night: "I’m here", then "Next for you".
 */
function NextJamCard({ jam, going }: { jam: NonNullable<Home['next_jam']>; going: Home['next_jam_going'] }) {
    const { tell } = useUndo();
    const setAttendance = useSetAttendance(jam.id, tell);
    const isLive = jam.status === 'in_session';
    const status = jamStatusWords(jam);
    const away = isLive ? null : daysAway(jam.starts_on);
    const when = isLive
        ? `Started ${jam.start_time ? startTime(jam.start_time) : 'today'}`
        : [jamDate(jam.starts_on), jam.start_time ? startTime(jam.start_time) : null].filter(Boolean).join(' · ');

    return (
        <section aria-labelledby="next-jam">
            <DeskHeading>
                <span id="next-jam">{isLive ? 'Tonight' : 'Your next jam'}</span>
            </DeskHeading>
            <div className="paper rounded-[4px] px-4 pt-2.5">
                <Link
                    to="/jams/$jamId"
                    state={cameFrom('Home')}
                    params={{ jamId: jam.id }}
                    className="-mx-1 flex items-center gap-2 rounded-[2px] px-1 focus-visible:outline-2 focus-visible:outline-ink"
                >
                    <span className="min-w-0 flex-1">
                        <span className={cn('flex items-center gap-1.5 text-xs font-semibold', isLive ? 'text-emerald-800' : 'text-muted')}>
                            <span className={cn('size-1.5 rounded-full', status.dot)} aria-hidden="true" />
                            {status.label}
                        </span>
                        <b className="block font-display text-lg leading-tight font-bold">{jam.name}</b>
                        <span className="mt-0.5 mb-2 block text-sm">
                            <b className="font-semibold">{when}</b>
                            {jam.venue_name ? ` · ${jam.venue_name}` : null}
                            {away ? <span className="text-muted">{` · ${away}`}</span> : null}
                        </span>
                    </span>
                    <ChevronRightIcon className="size-5 flex-none text-muted" aria-hidden="true" />
                </Link>
                <Featuring sets={jam.featured_sets} className="mb-2" />
                {jam.can_check_in && !jam.is_here ? (
                    <div className="border-t border-rule py-2.5">
                        <ImHere jam={jam} />
                    </div>
                ) : jam.can_check_in ? (
                    <>
                        {isLive ? <NextForYou jamId={jam.id} /> : null}
                        <p className="flex min-h-11 items-center border-t border-rule text-[13.5px] font-semibold text-you-ink">✓ You’re here</p>
                    </>
                ) : going ? (
                    <div className="pb-1">
                        <GoingLine
                            answer={jam.your_attendance}
                            going={going}
                            isFinished={false}
                            canAnswer={true}
                            onChange={(status) => setAttendance.mutate(status)}
                        />
                    </div>
                ) : null}
                {jam.your_song_count > 0 ? (
                    <Link
                        to="/jams/$jamId"
                        state={cameFrom('Home')}
                        params={{ jamId: jam.id }}
                        search={{ show: 'yours' }}
                        className="flex min-h-11 items-center border-t border-rule text-[13.5px] font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        You’re on {jam.your_song_count === 1 ? '1 song' : `${jam.your_song_count} songs`} ›
                    </Link>
                ) : null}
            </div>
        </section>
    );
}

/** Open parts you play that you could put your name in now. Tapping "+ Free" signs you up, with Undo. */
function GapsCard({ gaps, nextJamId }: { gaps: Home['gaps']; nextJamId: number | null }) {
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();
    const more = gaps.total - gaps.shown.length;

    const signUp = (gap: Gap) =>
        write.mutate(
            { kind: 'sign-up', slotId: gap.slot_id, version: gap.version, jamId: gap.jam_id },
            {
                onSuccess: (slot) =>
                    offerUndo({
                        message: `You're on ${lower(gap.part)} for ${gap.song}`,
                        onUndo: () => write.mutate({ kind: 'take-off', slotId: gap.slot_id, version: slot.version, jamId: gap.jam_id }),
                    }),
                onError: (error) => tell(messageOf(error, "Couldn't put your name down. Try again.")),
            },
        );

    if (gaps.total === 0) {
        return null;
    }

    return (
        <section aria-labelledby="gaps">
            <DeskHeading
                action={
                    more > 0 ? (
                        gaps.jam_ids.length === 1 ? (
                            <Link
                                to="/jams/$jamId"
                                state={cameFrom('Home')}
                                params={{ jamId: gaps.jam_ids[0]! }}
                                search={{ show: 'open' }}
                                className={deskLink}
                            >
                                {more} more ›
                            </Link>
                        ) : (
                            <Link to="/jams" className={deskLink}>
                                {more} more ›
                            </Link>
                        )
                    ) : null
                }
            >
                <span id="gaps">Parts you could play</span>
            </DeskHeading>
            <ul className="paper rounded-[4px] px-4 py-1">
                {gaps.shown.map((gap) => (
                    <li key={gap.slot_id} className="flex items-center justify-between gap-3 border-t border-rule py-2 text-sm first:border-t-0">
                        <span>
                            <b>{gap.part}</b> · {gap.song}
                            {/* The jam only when it isn't your next one (agreed 2026-12-23). */}
                            <span className="block text-xs text-muted">
                                {gap.jam_id === nextJamId ? gap.set : `${gap.set} · ${gap.jam}, ${jamDate(gap.starts_on)}`}
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => signUp(gap)}
                            disabled={write.isPending}
                            aria-label={`Put your name down for ${lower(gap.part)} on ${gap.song}`}
                            className="inline-flex min-h-11 shrink-0 items-center font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-45"
                        >
                            Sign up
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Home: requests waiting on you first, then what changed, your next jam, and gaps you could fill. Empty parts aren't shown. */
export function HomeView({ home }: { home: Home }) {
    // The app shell has already loaded who you are; Home only reads it.
    const { data: me } = useQuery({ ...meQueryOptions(), enabled: false });
    const firstName = me?.name.trim().split(/\s+/)[0];
    const isEmpty = home.needs_you.length === 0 && home.since.length === 0 && home.next_jam === null && home.gaps.total === 0;

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            {/* A greeting as the page's header, like the other places' titles (agreed 2026-12-21). */}
            <h1 className="font-display text-3xl font-bold text-desk-ink">{firstName ? `Hey, ${firstName}` : 'Hey'}</h1>
            <NeedsYouCard items={home.needs_you} />
            <SinceCard since={home.since} />
            {home.next_jam ? <NextJamCard jam={home.next_jam} going={home.next_jam_going} /> : null}
            <GapsCard gaps={home.gaps} nextJamId={home.next_jam?.id ?? null} />
            {isEmpty ? <p className="px-1 text-desk-muted">No jams on the sheet yet. The next one will show here.</p> : null}
        </div>
    );
}
