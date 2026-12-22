import { useQuery } from '@tanstack/react-query';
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
import { messageOf } from '@/features/sheet/queries';
import { LineButton } from '@/features/sheet/SetLines';
import { useCheckIn } from '@/features/sheet/WhosHere';
import { useClearSince, useHomeWrite, type Gap, type Home, type NeedsYou } from './queries';

const lower = (text: string) => text.toLowerCase();
const keyOf = (item: NeedsYou) => `${item.kind}:${item.id}`;

/** A heading on the desk above a piece of paper, with an optional link or button on the right. */
const deskLink = 'inline-flex min-h-11 items-center text-sm font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink';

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
                                <p className="text-xs text-muted">{where(item)}</p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {item.kind === 'swap-ask' ? (
                                        <>
                                            <LineButton tone="go" onClick={() => letHave(item)}>
                                                Let {item.from} have {item.part.toLowerCase()}
                                            </LineButton>
                                            <LineButton onClick={() => keep(item)}>Keep {item.part.toLowerCase()}</LineButton>
                                        </>
                                    ) : (
                                        <>
                                            <LineButton tone="go" onClick={() => answer(item, true)}>
                                                I'll play it
                                            </LineButton>
                                            <LineButton onClick={() => answer(item, false)}>Not this time</LineButton>
                                        </>
                                    )}
                                    <SheetLink jamId={item.jam_id} setId={item.set_id}>
                                        See the set
                                    </SheetLink>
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
    const className =
        'inline-flex min-h-11 items-center rounded-[3px] border-[1.5px] border-muted/45 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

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

/** What changed since you last looked: news that needs no answer. "Clear" marks it all seen. */
function SinceCard({ since }: { since: Home['since'] }) {
    const clear = useClearSince();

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
                {since.map((notice) => (
                    <li key={notice.id} className="border-t border-rule py-2 text-sm first:border-t-0">
                        {notice.jam_id !== null ? (
                            <Link
                                to="/jams/$jamId"
                                state={cameFrom('Home')}
                                params={{ jamId: notice.jam_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                {notice.text}
                            </Link>
                        ) : notice.set_id !== null ? (
                            <Link
                                to="/sets/$setId"
                                state={cameFrom('Home')}
                                params={{ setId: notice.set_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                {notice.text}
                            </Link>
                        ) : notice.song_id !== null ? (
                            <Link
                                to="/songbook/$songId"
                                state={cameFrom('Home')}
                                params={{ songId: notice.song_id }}
                                className="focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                {notice.text}
                            </Link>
                        ) : (
                            notice.text
                        )}
                        <span className="ml-1.5 text-xs text-muted">{ago(notice.created_at)}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Your next jam and your parts in it, in running order. */
/** "I'm here" on the day, one tap from opening the app (agreed 2026-12-20). */
function ImHere({ jam }: { jam: NonNullable<Home['next_jam']> }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(jam.id, tell);

    if (jam.is_here) {
        return <p className="mt-2 text-sm font-semibold text-you-ink">✓ You’re here</p>;
    }

    return (
        <button
            type="button"
            className="mt-2 min-h-11 rounded-[3px] bg-action px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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

function NextJamCard({ jam, parts }: { jam: NonNullable<Home['next_jam']>; parts: Home['your_parts'] }) {
    const details = [
        jamDate(jam.starts_on),
        jam.start_time ? startTime(jam.start_time) : null,
        jam.venue_name,
        jam.your_attendance === 'coming' ? "You're going" : jam.your_attendance === 'not_coming' ? 'Not going' : null,
    ].filter(Boolean);

    return (
        <section aria-labelledby="next-jam">
            <DeskHeading
                action={
                    <Link to="/jams/$jamId" state={cameFrom('Home')} params={{ jamId: jam.id }} className={deskLink}>
                        Open sheet ›
                    </Link>
                }
            >
                <span id="next-jam">Your next jam</span>
            </DeskHeading>
            <div className="paper rounded-[4px] px-4 py-3">
                <h3 className="font-display text-lg font-bold">{jam.name}</h3>
                <p className="text-sm text-muted">{details.join(' · ')}</p>
                <Featuring sets={jam.featured_sets} />
                {jam.can_check_in ? <ImHere jam={jam} /> : null}
                {parts.length > 0 ? (
                    <ul className="mt-2 text-sm">
                        {parts.map((part) => (
                            <li key={part.slot_id} className="flex justify-between gap-3 border-t border-rule py-1.5">
                                <span>
                                    <b>{part.part}</b> · {part.song}
                                </span>
                                <span className="text-muted">{part.is_your_set ? 'Your set' : part.set}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-1 text-sm">You're not down for anything yet.</p>
                )}
            </div>
        </section>
    );
}

/** Open parts you play that you could put your name in now. Tapping "+ Free" signs you up, with Undo. */
function GapsCard({ gaps }: { gaps: Home['gaps'] }) {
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
            <DeskHeading>
                <span id="gaps">Parts you could play</span>
            </DeskHeading>
            <ul className="paper rounded-[4px] px-4 py-1">
                {gaps.shown.map((gap) => (
                    <li key={gap.slot_id} className="flex items-center justify-between gap-3 border-t border-rule py-2 text-sm first:border-t-0">
                        <span>
                            <b>{gap.part}</b> on {gap.song}
                            <span className="block text-xs text-muted">
                                {gap.set} · {gap.jam}, {jamDate(gap.starts_on)}
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => signUp(gap)}
                            disabled={write.isPending}
                            aria-label={`Put your name down for ${lower(gap.part)} on ${gap.song}`}
                            className={cn(
                                'inline-flex min-h-11 shrink-0 items-center rounded-[3px] border-[1.5px] border-dashed border-action-quiet px-3 font-semibold text-action-ink',
                                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-45',
                            )}
                        >
                            + Free
                        </button>
                    </li>
                ))}
                {more > 0 ? <li className="border-t border-rule py-2 text-sm text-muted">and {more === 1 ? '1 more' : `${more} more`} on the sheets</li> : null}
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
            {home.next_jam ? <NextJamCard jam={home.next_jam} parts={home.your_parts} /> : null}
            <GapsCard gaps={home.gaps} />
            {isEmpty ? <p className="px-1 text-desk-muted">No jams on the sheet yet. The next one will show here.</p> : null}
        </div>
    );
}
