import { useQuery } from "@tanstack/react-query";
import { cameFrom } from "@/components/BackLink";
import { Link } from "@tanstack/react-router";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Count } from "@/lib/status";
import { useUndo } from "@/components/UndoToast";
import { DeskHeading } from "@/components/DeskHeading";
import { TitleWithTips, usePageTips } from "@/features/tips/PageTips";
import { JamCard } from "@/components/JamCard";
import { meQueryOptions } from "@/features/auth/queries";
import { ago, dayWordTitle, jamDate, visitTime } from "@/lib/dates";
import { jamQueryOptions, messageOf } from "@/features/sheet/queries";
import {
    upcoming,
    yourNextTurn,
    yourTurnInWords,
} from "@/features/sheet/tonight";
import { useCheckIn } from "@/features/sheet/WhosHere";
import {
    useHomeWrite,
    useSeenOnLeavingHome,
    type Home,
    type NeedsYou,
} from "./queries";
import { OpenSongs, useSignUpInPlace } from "@/features/parts/OpenSongs";
import {
    PEOPLE_UNFOLDED,
    PeopleUnfold,
    UnfoldChevron,
} from "@/components/PeopleUnfold";
import { PersonFace } from "@/components/PersonFace";
import { CalendarIcon, ChevronRightIcon } from "@heroicons/react/20/solid";
import { cn } from "@/lib/cn";
import {
    filledButton as primaryButton,
    plainButton,
} from "@/components/buttons";

const lower = (text: string) => text.toLowerCase();
const keyOf = (item: NeedsYou) => `${item.kind}:${item.id}`;

/** A heading on the desk above a piece of paper, with an optional link or button on the right. */
const deskLink =
    "inline-flex min-h-11 items-center text-body font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink";

/** Where an ask is, small under it: "Priya's set · Friday jam". */
function where(item: { set: string; jam: string | null }): string {
    return [item.set, item.jam].filter(Boolean).join(" · ");
}

/**
 * Asks waiting on your answer, answered right here with the same words and Undo as the sheet. An
 * answered ask stays in place, in words, until you leave Home, so nothing jumps under your thumb.
 */
function NeedsYouCard({ items }: { items: NeedsYou[] }) {
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();
    const [answered, setAnswered] = useState<
        Map<string, { item: NeedsYou; text: string; index: number }>
    >(new Map());

    const shown = useMemo(() => {
        const live = items.map((item) => ({
            item,
            text: answered.get(keyOf(item))?.text ?? null,
        }));
        const liveKeys = new Set(items.map(keyOf));
        const gone = [...answered.values()]
            .filter(({ item }) => !liveKeys.has(keyOf(item)))
            .sort((a, b) => a.index - b.index);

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
                next.set(keyOf(item), {
                    item,
                    text,
                    index: shown.findIndex(
                        (row) => keyOf(row.item) === keyOf(item),
                    ),
                });
            }

            return next;
        });

    const failed = (item: NeedsYou) => (error: unknown) => {
        mark(item, null);
        tell(messageOf(error, "Couldn't send that. Try again."));
    };

    const letHave = (item: NeedsYou) => {
        mark(
            item,
            `You let ${item.from} have ${lower(item.part)} on ${item.song}`,
        );
        write.mutate(
            { kind: "let-have", swapAskId: item.id, jamId: item.jam_id },
            {
                onSuccess: () =>
                    offerUndo({
                        message: `${item.from}'s on ${lower(item.part)} now`,
                        onUndo: () => {
                            mark(item, null);
                            write.mutate(
                                {
                                    kind: "take-back",
                                    swapAskId: item.id,
                                    jamId: item.jam_id,
                                },
                                {
                                    onError: (error) =>
                                        tell(
                                            messageOf(
                                                error,
                                                "Couldn't take the part back.",
                                            ),
                                        ),
                                },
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
            { kind: "keep", swapAskId: item.id, jamId: item.jam_id },
            {
                onSuccess: () =>
                    offerUndo({
                        message: `Kept ${lower(item.part)} on ${item.song}`,
                        onUndo: () => {
                            mark(item, null);
                            write.mutate(
                                {
                                    kind: "ask-again-to-swap",
                                    swapAskId: item.id,
                                    jamId: item.jam_id,
                                },
                                {
                                    onError: (error) =>
                                        tell(
                                            messageOf(
                                                error,
                                                "Couldn't undo that.",
                                            ),
                                        ),
                                },
                            );
                        },
                    }),
                onError: failed(item),
            },
        );
    };

    const answer = (item: NeedsYou, isIn: boolean) => {
        mark(
            item,
            isIn
                ? `You're on ${lower(item.part)} for ${item.song}`
                : `Not this time: ${lower(item.part)} on ${item.song}`,
        );
        write.mutate(
            {
                kind: isIn ? "in" : "not-this-time",
                slotAskId: item.id,
                jamId: item.jam_id,
            },
            {
                onSuccess: () =>
                    tell(
                        isIn
                            ? `You're on ${lower(item.part)} for ${item.song}`
                            : `Not this time: ${lower(item.part)} on ${item.song}`,
                    ),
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
                    {waiting > 0 ? (
                        <Count
                            count={waiting}
                            label={`${waiting} waiting for your answer`}
                        />
                    ) : null}
                </span>
            </DeskHeading>
            <ul className="paper rounded-[4px] px-4 py-1">
                {shown.map(({ item, text }) => (
                    <li
                        key={keyOf(item)}
                        className="border-t border-rule py-3 first:border-t-0"
                    >
                        {text !== null ? (
                            <p className="text-body text-muted">{text}</p>
                        ) : (
                            <>
                                <p className="text-body">
                                    {item.kind === "swap-ask" ? (
                                        <>
                                            <b>{item.from}</b> asked for your{" "}
                                            {lower(item.part)} on{" "}
                                            <b>{item.song}</b>
                                        </>
                                    ) : (
                                        <>
                                            <b>{item.from}</b> asked you to play{" "}
                                            {lower(item.part)} on{" "}
                                            <b>{item.song}</b>
                                            {item.would_free ? (
                                                <>
                                                    . Taking the part will free
                                                    up your {item.would_free} on
                                                    that song.
                                                </>
                                            ) : null}
                                        </>
                                    )}
                                </p>
                                <p className="mt-1 text-detail text-muted">
                                    {where(item)} ·{" "}
                                    <SetLink setId={item.set_id}>
                                        See the set
                                    </SetLink>
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    {item.kind === "swap-ask" ? (
                                        <>
                                            <button
                                                type="button"
                                                className={primaryButton}
                                                onClick={() => letHave(item)}
                                            >
                                                Let {item.from} have{" "}
                                                {item.part.toLowerCase()}
                                            </button>
                                            <button
                                                type="button"
                                                className={plainButton}
                                                onClick={() => keep(item)}
                                            >
                                                Keep {item.part.toLowerCase()}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                className={primaryButton}
                                                onClick={() =>
                                                    answer(item, true)
                                                }
                                            >
                                                I'll play it
                                            </button>
                                            <button
                                                type="button"
                                                className={plainButton}
                                                onClick={() =>
                                                    answer(item, false)
                                                }
                                            >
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

/** To the set's own page, scheduled or planned. */
function SetLink({ setId, children }: { setId: number; children: ReactNode }) {
    return (
        <Link
            to="/sets/$setId"
            state={cameFrom("Home")}
            params={{ setId }}
            className="underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
        >
            {children}
        </Link>
    );
}

/** New notifications shown before "2 more" (agreed 2026-12-29: up to five). */
const NOTICES_SHOWN = 5;

type Notice = Home["since"][number];

/** A notice with who and what in bold: "**Priya** signed up for **keys** on **Jolene**". */
export function WithBold({
    text,
    bold,
}: {
    text: string;
    bold: readonly string[];
}) {
    const words = [...bold]
        .filter((word) => word !== "")
        .sort((a, b) => b.length - a.length);

    if (words.length === 0) {
        return <>{text}</>;
    }

    const pattern = new RegExp(
        `(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
        "g",
    );

    return (
        <>
            {text
                .split(pattern)
                .map((piece, index) =>
                    words.includes(piece) ? <b key={index}>{piece}</b> : piece,
                )}
        </>
    );
}

/**
 * Home's timeline (agreed 2026-12-29, mock-up https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu,
 * board D): what's new since your last visit, then the latest seen ones under "Earlier", each
 * with the face of whoever did it and what it's about. Leaving Home marks the new ones seen.
 */
function NotificationsCard({
    since,
    earlier,
    lastVisitAt,
    className,
}: {
    since: Home["since"];
    earlier: Home["earlier"];
    lastVisitAt: string | null;
    className?: string;
}) {
    useSeenOnLeavingHome(since[0]?.id ?? null);
    const [isShowingAll, setIsShowingAll] = useState(false);
    const shown = isShowingAll ? since : since.slice(0, NOTICES_SHOWN);
    const more = since.length - shown.length;

    if (since.length === 0 && earlier.length === 0) {
        return null;
    }

    return (
        <section aria-labelledby="whats-happening" className={className}>
            <DeskHeading>
                <span id="whats-happening">What’s happening</span>
            </DeskHeading>
            <div className="paper rounded-[4px] px-4 pb-1">
                {since.length > 0 ? (
                    <>
                        <TimelineLabel isNew>
                            {lastVisitAt
                                ? `Since your last visit · ${visitTime(lastVisitAt)}`
                                : "Since your last visit"}
                        </TimelineLabel>
                        <ol>
                            {shown.map((notice, index) => (
                                <TimelineRow
                                    key={notice.id}
                                    notice={notice}
                                    isLast={index === shown.length - 1}
                                />
                            ))}
                        </ol>
                        {more > 0 ? (
                            <button
                                type="button"
                                onClick={() => setIsShowingAll(true)}
                                className="mb-2 min-h-11 text-body font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                {more} more
                            </button>
                        ) : null}
                    </>
                ) : null}
                {earlier.length > 0 ? (
                    <>
                        <TimelineLabel>Earlier</TimelineLabel>
                        <ol>
                            {earlier.map((notice, index) => (
                                <TimelineRow
                                    key={notice.id}
                                    notice={notice}
                                    isLast={index === earlier.length - 1}
                                    isSeen
                                />
                            ))}
                        </ol>
                    </>
                ) : null}
            </div>
        </section>
    );
}

function TimelineLabel({
    isNew = false,
    children,
}: {
    isNew?: boolean;
    children: ReactNode;
}) {
    return (
        <h3
            className={cn(
                "flex items-center gap-2.5 pt-3 pb-2 text-tag font-bold tracking-wide uppercase",
                isNew ? "text-action-ink" : "text-muted",
            )}
        >
            <span className="whitespace-nowrap">{children}</span>
            <span className="h-px flex-1 bg-rule" aria-hidden="true" />
        </h3>
    );
}

/** One notice on the timeline: a face on the line, the notice, then what it's about and when. */
function TimelineRow({
    notice,
    isLast,
    isSeen = false,
}: {
    notice: Notice;
    isLast: boolean;
    isSeen?: boolean;
}) {
    const about =
        notice.is_your_set && notice.set ? (
            <>
                <span
                    className={cn(
                        "font-semibold",
                        isSeen ? undefined : "text-you-ink",
                    )}
                >
                    Your set
                </span>{" "}
                · {notice.set}
            </>
        ) : (
            [notice.set, notice.jam].filter(Boolean).join(" · ")
        );

    return (
        <li className="flex gap-3">
            <div
                className={cn(
                    "flex w-9 flex-none flex-col items-center",
                    isSeen && "opacity-50",
                )}
            >
                {notice.who ? (
                    <PersonFace
                        name={notice.who.name}
                        photoUrl={notice.who.photo_url}
                        className="size-9 text-detail"
                    />
                ) : (
                    <span
                        className="grid size-9 flex-none place-items-center rounded-full bg-desk-bar text-desk-ink"
                        aria-hidden="true"
                    >
                        <CalendarIcon className="size-4" />
                    </span>
                )}
                {isLast ? null : (
                    <span
                        className="my-1 w-0.5 flex-1 bg-rule"
                        aria-hidden="true"
                    />
                )}
            </div>
            <div
                className={cn(
                    "min-w-0 flex-1 pt-1.5 text-body",
                    isLast ? "pb-2" : "pb-3.5",
                    isSeen && "text-muted",
                )}
            >
                <NoticeLink notice={notice}>
                    <WithBold text={notice.text} bold={notice.bold} />
                </NoticeLink>
                <p className="mt-0.5 flex justify-between gap-2 text-detail text-muted">
                    <span>{about}</span>
                    <span className="whitespace-nowrap">
                        {ago(notice.created_at)}
                    </span>
                </p>
            </div>
        </li>
    );
}

/** Tapping a notice opens what it's about: the set's page, the jam, or the song. */
function NoticeLink({
    notice,
    children,
}: {
    notice: Notice;
    children: ReactNode;
}) {
    const className = "focus-visible:outline-2 focus-visible:outline-ink";

    if (notice.set_id !== null) {
        return (
            <Link
                to="/sets/$setId"
                state={cameFrom("Home")}
                params={{ setId: notice.set_id }}
                className={className}
            >
                {children}
            </Link>
        );
    }

    if (notice.jam_id !== null) {
        return (
            <Link
                to="/jams/$jamId"
                state={cameFrom("Home")}
                params={{ jamId: notice.jam_id }}
                className={className}
            >
                {children}
            </Link>
        );
    }

    if (notice.song_id !== null) {
        return (
            <Link
                to="/songbook/$songId"
                state={cameFrom("Home")}
                params={{ songId: notice.song_id }}
                className={className}
            >
                {children}
            </Link>
        );
    }

    return <>{children}</>;
}

/** "I'm here" on the day, one tap from opening the app (agreed 2026-12-20). */
function ImHere({ jam }: { jam: NonNullable<Home["next_jam"]> }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(jam.id, tell);

    return (
        <button
            type="button"
            className={primaryButton}
            onClick={() =>
                checkIn.mutate(
                    { kind: "you-in" },
                    {
                        onSuccess: () =>
                            offerUndo({
                                message: `You’re checked in at ${jam.name}`,
                                onUndo: () =>
                                    checkIn.mutate({ kind: "you-out" }),
                            }),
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
        <p className="border-t border-rule py-3 text-body">
            <span className="block text-tag font-bold tracking-wide text-you-ink uppercase">
                Next for you
            </span>
            {yourTurnInWords(turn, list[0]?.set.id)}
        </p>
    ) : null;
}

/**
 * Next jam (whether or not you're going, agreed 2026-12-24): the jam card, as on Jams (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/JWv47dve8rUuyWF28mYwFs), going line and your songs included. On the
 * night: "I’m here", then "Next for you", in place of going.
 */
function NextJamCard({ jam }: { jam: NonNullable<Home["next_jam"]> }) {
    return (
        <section aria-labelledby="next-jam">
            <DeskHeading>
                <span id="next-jam">
                    {jam.status === "in_session"
                        ? dayWordTitle(jam.day_word)
                        : "Next jam"}
                </span>
            </DeskHeading>
            <JamCard jam={jam} from="Home">
                {jam.can_check_in && !jam.is_here ? (
                    <div className="border-t border-rule py-3">
                        <ImHere jam={jam} />
                    </div>
                ) : jam.can_check_in ? (
                    <>
                        {jam.status === "in_session" ? (
                            <NextForYou jamId={jam.id} />
                        ) : null}
                        <p className="flex min-h-11 items-center border-t border-rule text-body font-semibold text-you-ink">
                            ✓ You’re here
                        </p>
                    </>
                ) : undefined}
            </JamCard>
        </section>
    );
}

/** "Priya, Sam and 2 others": first names for a set's people on Home (agreed 2026-12-28). */
export function peopleInWords(people: { name: string }[]): string {
    const first = (person: { name: string } | undefined) =>
        person?.name.trim().split(/\s+/)[0] ?? "";

    if (people.length === 0) {
        return "Nobody playing yet";
    }

    if (people.length <= 2) {
        return people.map(first).join(" and ");
    }

    const others = people.length - 2;

    return `${first(people[0])}, ${first(people[1])} and ${others} ${others === 1 ? "other" : "others"}`;
}

/**
 * A set's faces and "Sofie, Tess and 2 others ⌄", unfolding in place to the names (agreed 2026-12-28,
 * mock-up https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5); past ten, "All 22 playing ›".
 */
function SetPeople({ set }: { set: Home["gaps"]["sets"][number] }) {
    const [isOpen, setIsOpen] = useState(false);
    const unfoldId = useId();
    const faces = (
        <>
            {set.people.slice(0, 4).map((person) => (
                <PersonFace
                    key={person.id}
                    name={person.name}
                    photoUrl={person.photo_url}
                    className="-ml-1.5 size-7 text-tag ring-2 ring-surface first:ml-0"
                />
            ))}
            <span
                className={cn(
                    "text-detail text-muted",
                    set.people.length > 0 && "ml-2",
                )}
            >
                {peopleInWords(set.people)}
            </span>
        </>
    );

    if (set.people.length === 0) {
        return <span className="mt-2 flex min-h-11 items-center">{faces}</span>;
    }

    return (
        <>
            <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={unfoldId}
                onClick={() => setIsOpen(!isOpen)}
                className="mt-1 flex min-h-11 items-center gap-1.5 rounded-[2px] text-left text-muted focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="flex items-center">{faces}</span>
                <UnfoldChevron isOpen={isOpen} />
            </button>
            {isOpen ? (
                <div className="line-open">
                    <PeopleUnfold
                        id={unfoldId}
                        people={set.people}
                        you={null}
                        from="Home"
                        more={
                            set.people.length > PEOPLE_UNFOLDED ? (
                                <Link
                                    to="/sets/$setId/playing"
                                    params={{ setId: set.id }}
                                    state={cameFrom("Home")}
                                    className="flex min-h-11 items-center text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    {`All ${set.people.length} playing ›`}
                                </Link>
                            ) : null
                        }
                    />
                </div>
            ) : null}
        </>
    );
}

/**
 * Parts you could play, grouped by set as on their own page (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/7BnZdKcrWbq5o2QXGaEwJq): up to two sets, a couple of songs each, with
 * the sheet's free-part notes. Tapping one signs you up with Undo; the card is kept as it first
 * came, so the note turns to yours in place and nothing moves until Home is opened again.
 */
function GapsCard({
    gaps: latest,
    nextJamId,
}: {
    gaps: Home["gaps"];
    nextJamId: number | null;
}) {
    const [gaps] = useState(latest);
    const { taken, signUp, isBusy } = useSignUpInPlace();

    if (gaps.total === 0) {
        return null;
    }

    return (
        <section aria-labelledby="gaps">
            <DeskHeading
                action={
                    <Link
                        to="/parts"
                        state={cameFrom("Home")}
                        className={deskLink}
                    >
                        All {gaps.total} ›
                    </Link>
                }
            >
                <span id="gaps">Parts you could play</span>
            </DeskHeading>
            <div className="paper rounded-[4px] px-4">
                {gaps.sets.map((set) => (
                    <article
                        key={set.id}
                        aria-label={set.name}
                        className="border-t border-rule pt-3 first:border-t-0"
                    >
                        {/* The top is one tap to this set on Parts you could play, a step further into the same list
                            (agreed 2026-12-28, mock-up https://claude.ai/artifact/12b5LQbzNKxQsdFqrUCmPo). The faces under it unfold on their own. */}
                        <Link
                            to="/parts"
                            hash={`set-${set.id}`}
                            state={cameFrom("Home")}
                            className="-mx-1 block rounded-[2px] px-1 focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            <span className="flex items-start justify-between gap-2">
                                <span className="text-heading">{set.name}</span>
                                <ChevronRightIcon
                                    className="mt-0.5 size-5 flex-none text-muted"
                                    aria-hidden="true"
                                />
                            </span>
                            {/* The jam only when it isn't your next one (agreed 2026-12-23). */}
                            {set.jam?.id !== nextJamId || nextJamId === null ? (
                                <span className="block text-detail text-muted">
                                    {set.jam
                                        ? `${set.jam.name}, ${jamDate(set.jam.starts_on)}`
                                        : "Looking for performers"}
                                </span>
                            ) : null}
                        </Link>
                        <SetPeople set={set} />
                        <OpenSongs
                            set={set}
                            taken={taken}
                            onSignUp={signUp}
                            isBusy={isBusy}
                            className="mt-2 lg:grid lg:grid-cols-2 lg:gap-x-7"
                        />
                        {set.more_songs > 0 ? (
                            <Link
                                to="/parts"
                                hash={`set-${set.id}`}
                                state={cameFrom("Home")}
                                className="-mt-1 mb-1 flex min-h-11 items-center text-detail text-muted underline decoration-muted/45 underline-offset-3 focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                {set.more_songs === 1
                                    ? "1 more song"
                                    : `${set.more_songs} more songs`}
                            </Link>
                        ) : null}
                    </article>
                ))}
            </div>
        </section>
    );
}

/** Home: requests waiting on you first, then what changed, your next jam, and gaps you could fill. Empty parts aren't shown. */
export function HomeView({ home }: { home: Home }) {
    // The app shell has already loaded who you are; Home only reads it.
    const { data: me } = useQuery({ ...meQueryOptions(), enabled: false });
    const firstName = me?.name.trim().split(/\s+/)[0];
    const tips = usePageTips("home");
    const isEmpty =
        home.needs_you.length === 0 &&
        home.since.length === 0 &&
        home.earlier.length === 0 &&
        home.next_jam === null &&
        home.gaps.total === 0;

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:max-w-none">
            {/* A greeting as the page's header, like the other places' titles (agreed 2026-12-21). */}
            <TitleWithTips button={tips.button}>
                <h1 className="text-title text-desk-ink">
                    {firstName ? `Hey, ${firstName}` : "Hey"}
                </h1>
            </TitleWithTips>
            {tips.note}
            {/* On laptops, what's happening runs down the right and the rest stays on the left (agreed
                2026-12-29, board F of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu). On phones the left
                column's wrapper steps aside (`contents`), so the order is the same as it always was. */}
            <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start lg:gap-x-8">
                <div className="contents lg:flex lg:flex-col lg:gap-3">
                    <NeedsYouCard items={home.needs_you} />
                    <div className="order-3 flex flex-col gap-3 lg:order-none">
                        {home.next_jam ? (
                            <NextJamCard jam={home.next_jam} />
                        ) : null}
                        <GapsCard
                            gaps={home.gaps}
                            nextJamId={home.next_jam?.id ?? null}
                        />
                    </div>
                </div>
                <NotificationsCard
                    since={home.since}
                    earlier={home.earlier}
                    lastVisitAt={home.last_visit_at}
                    className="order-2 lg:sticky lg:top-6 lg:order-none"
                />
            </div>
            {isEmpty ? (
                <p className="px-1 text-body text-desk-muted">
                    No jams on the sheet yet. The next one will show here.
                </p>
            ) : null}
        </div>
    );
}
