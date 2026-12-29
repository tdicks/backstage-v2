import {
    useIsMutating,
    useQuery,
    useQueryClient,
    useSuspenseQuery,
} from "@tanstack/react-query";
import { useKeepTappedInPlace } from "@/lib/useKeepTappedInPlace";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { Link, useNavigate } from "@tanstack/react-router";
import { cameFrom } from "@/components/BackLink";
import { SetSongRow } from "@/components/SetSongRow";
import { rowTap, RowWords, RowSign } from "@/components/Row";
import { SongLinks } from "@/components/SongLinks";
import { Slot, type SlotState } from "@/components/Slot";
import { useUndo } from "@/components/UndoToast";
import { meQueryOptions } from "@/features/auth/queries";
import { Arrives, SettledAfterFirstShow } from "@/lib/motion";
import { listInWords } from "@/lib/words";
import { GoingLine } from "./GoingLine";
import { JamHeader } from "./JamHeader";
import { useSetWrite, type SetWrite } from "./setQueries";
import { AddPartLine } from "./SetLines";
import { ToolWord } from "@/components/ToolWord";
import { NewSetCard } from "./NewSetCard";
import { SetOnSheet } from "./SetOnSheet";
import { askedNames, quickPicksOptions } from "./whoPlays";
import { AskForPartLine, canOpenSwapLine, useSwapChoices } from "./SwapLines";
import { Tray, TrayRow, TrayRows } from "./Tray";
import {
    SlotChoicesLine,
    SwapToLine,
    useAnswerAsk,
    WhoPlaysLine,
} from "./WhoPlaysLines";
import { FinishJam } from "./FinishJam";
import { SheetWithNowStrip, TonightLine } from "./NowStrip";
import { FilterPills, type FilterPill } from "@/components/FilterPills";
import { FilteredNote } from "@/components/FilteredNote";
import { SearchBox } from "@/components/SearchBox";
import { DeskHeading } from "@/components/DeskHeading";
import { filledButton } from "@/components/buttons";
import { cn } from "@/lib/cn";
import { otherSetsWith } from "./sameSong";
import { goingWord, tonightBySet, type GoingWord } from "./tonight";
import { asShown } from "./editAs";
import { ConnectionNotice } from "./ConnectionNotice";
import {
    LiveSheetProvider,
    useLiveSheet,
    useTakenWhileOpen,
} from "./liveSheet";
import { SongNote, SongNoteLine } from "./SongNote";
import { AreYouHere, WhosHere } from "./WhosHere";
import {
    isSavingSlot,
    jamQueryOptions,
    useUndoUnlessChanged,
    useSetAttendance,
    useSignUp,
    useTakeNameOff,
    type SheetSet,
    type SheetSlot,
    type SheetSong,
} from "./queries";

function slotState(
    slot: SheetSlot,
    set: SheetSet,
    picksWhoPlays: boolean,
): SlotState {
    if (slot.asks.some((ask) => ask.person.kind === "you")) {
        return "asked-you";
    }

    if (slot.person === null && slot.asks.length > 0) {
        return "asked";
    }

    // The people running a set choose who plays whether or not it's taking names (a planned set never is).
    if (slot.person === null) {
        return slot.abilities.sign_up || set.is_taking_names || picksWhoPlays
            ? "free"
            : "not-taking-names";
    }

    if (slot.person.kind === "you") {
        return slot.swap_asks.length > 0 ? "asked-for" : "you";
    }

    return slot.person.attendance === "not_coming" ? "cant-work" : "someone";
}

/** Which line is open under a song: the song's own line, adding a part, or a slot (to choose who plays, or ask for it). */
export type OpenLine =
    | { songId: number; line: "add-part" | "take-part-off" }
    | { songId: number; line: "slot"; slotIds: number[]; isPicking?: boolean }
    | { songId: number; line: "swap"; slotId: number };

type SongProps = {
    jamId: number;
    set: SheetSet;
    song: SheetSong;
    open: OpenLine | null;
    onOpen: (line: OpenLine | null) => void;
    onSignUp: (slot: SheetSlot) => void;
    onTakeOff: (slot: SheetSlot) => void;
    /** The song on now, while the jam is on. */
    isNow?: boolean;
    /** The jam is on: the people who can tick songs off get a tick circle on each song. */
    isLive?: boolean;
    /** "Not going" or "Not coming" on a slot whose person isn't there (agreed 2026-12-28). */
    goingWord?: GoingWord;
    /** "Also on Priya's set": another set at this jam has the same song. */
    alsoOn?: string | null;
    /** Just the notes and their lines, for a song opened on a Sets page card. */
    isTitleHidden?: boolean;
    /** The song title's heading level (see SetSongRow). */
    level?: 3 | 4;
    /**
     * The jam's host or an admin has the cog on for someone else's set: they choose who plays each
     * part, and nothing else (agreed 2026-12-24).
     */
    isEditingWhoPlays?: boolean;
};

/** The rarer tools on an open song: small underlined words, quieter than its links and its parts. */
export function SongOnSheet({
    jamId,
    set,
    song,
    open,
    onOpen,
    onSignUp,
    onTakeOff,
    isNow = false,
    isLive = false,
    goingWord: word = "going",
    alsoOn = null,
    isTitleHidden = false,
    level = 3,
    isEditingWhoPlays = false,
}: SongProps) {
    const { offerUndo, tell } = useUndo();
    const queryClient = useQueryClient();
    const [isSongOpen, setIsSongOpen] = useState(false);
    const live = useLiveSheet();
    const setWrite = useSetWrite(jamId, tell);
    const write = (change: SetWrite) =>
        setWrite.mutateAsync(change).catch(() => null);
    const runsSet = set.abilities.manage;
    // Tapping a part to choose who plays: the people running the set, or the host or an admin editing it here.
    const picksWhoPlays = runsSet || isEditingWhoPlays;
    const close = () => onOpen(null);
    const openSlots =
        open?.line === "slot"
            ? song.slots.filter((slot) => open.slotIds.includes(slot.id))
            : [];
    const answer = useAnswerAsk(jamId);
    const swapChoices = useSwapChoices(jamId);
    const slotIds = song.slots.map((slot) => slot.id);
    const isSaving =
        useIsMutating({
            predicate: (mutation) => isSavingSlot(mutation, slotIds),
        }) > 0;

    const rubOutPart = (slot: SheetSlot) => {
        void write({ kind: "rub-out-part", slotId: slot.id });
        offerUndo({
            message: `Removed ${slot.part.name.toLowerCase()} from ${song.title}`,
            onUndo: () => void write({ kind: "restore-part", slotId: slot.id }),
        });
        close();
    };

    // Open, a song shows Lyrics · Tab · Play, then the tools for the people running the set. Several can
    // be open at once. On a Sets card the card's own row opens the song, so it shows open with no ✕.
    const isSongShowing = isTitleHidden || isSongOpen;
    // While the jam is on, songs are ticked off in the run sheet; the sheet shows marks only (agreed 2026-12-25).
    const tickOff = () => {
        const played = song.played_at === null;
        void write({ kind: "tick-off", setSongId: song.id, played });
        offerUndo({
            message: played
                ? `${song.title} ticked off as played`
                : `${song.title} unticked`,
            onUndo: () =>
                void write({
                    kind: "tick-off",
                    setSongId: song.id,
                    played: !played,
                }),
        });
    };
    const drawer = isSongShowing ? (
        <div
            className="line-open flex flex-col pb-1"
            role="group"
            aria-label={
                runsSet
                    ? `${song.title}: lyrics, tab, play and changes`
                    : `${song.title}: lyrics, tab and play`
            }
        >
            <SongLinks song={song}>
                {isTitleHidden ? null : (
                    <button
                        type="button"
                        aria-label={`Close ${song.title}`}
                        title="Close"
                        onClick={() => setIsSongOpen(false)}
                        className="-mr-1 ml-auto inline-grid size-11 place-items-center text-muted focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        <XMarkIcon className="size-5" aria-hidden="true" />
                    </button>
                )}
            </SongLinks>
            {(set.abilities.tick_off && !isLive) || runsSet ? (
                <div className="-mt-1 flex w-full flex-wrap gap-x-4">
                    {set.abilities.tick_off && !isLive ? (
                        <ToolWord
                            tone={song.played_at === null ? "you" : undefined}
                            onClick={tickOff}
                        >
                            {song.played_at === null
                                ? "✓ Played"
                                : "Not played"}
                        </ToolWord>
                    ) : null}
                    {runsSet ? (
                        <>
                            <ToolWord
                                isExpanded={open?.line === "add-part"}
                                onClick={() =>
                                    onOpen(
                                        open?.line === "add-part"
                                            ? null
                                            : {
                                                  songId: song.id,
                                                  line: "add-part",
                                              },
                                    )
                                }
                            >
                                + Add a part
                            </ToolWord>
                            {song.slots.length > 0 ? (
                                <ToolWord
                                    isExpanded={open?.line === "take-part-off"}
                                    onClick={() =>
                                        onOpen(
                                            open?.line === "take-part-off"
                                                ? null
                                                : {
                                                      songId: song.id,
                                                      line: "take-part-off",
                                                  },
                                        )
                                    }
                                >
                                    − Remove a part
                                </ToolWord>
                            ) : null}
                            <ToolWord
                                tone="problem"
                                onClick={() => {
                                    void write({
                                        kind: "rub-out-song",
                                        setSongId: song.id,
                                    });
                                    offerUndo({
                                        message: `Deleted ${song.title}`,
                                        onUndo: () =>
                                            void write({
                                                kind: "restore-song",
                                                setSongId: song.id,
                                            }),
                                    });
                                }}
                            >
                                Delete song
                            </ToolWord>
                        </>
                    ) : null}
                </div>
            ) : null}
        </div>
    ) : null;

    let below: ReactNode = null;

    if (open?.line === "take-part-off") {
        below = (
            <Tray
                label={`Remove which part from ${song.title}?`}
                pointAt="opener"
            >
                <TrayRows>
                    {song.slots.map((slot) => (
                        <TrayRow
                            key={slot.id}
                            mark="−"
                            tone="problem"
                            title={slot.part.name}
                            label={`Remove ${slot.part.name.toLowerCase()}`}
                            detail={
                                slot.person
                                    ? `${slot.person.kind === "you" ? "You come" : `${slot.person.name} comes`} off too`
                                    : "Nobody’s on this part"
                            }
                            onClick={() => rubOutPart(slot)}
                        />
                    ))}
                </TrayRows>
            </Tray>
        );
    } else if (open?.line === "add-part") {
        below = (
            <AddPartLine
                songTitle={song.title}
                has={song.slots.map((slot) => slot.part.name)}
                onAdd={(part) => {
                    const before = new Set(song.slots.map((slot) => slot.id));

                    void write({
                        kind: "add-part",
                        setSongId: song.id,
                        ...part,
                    }).then((updated) => {
                        const added = updated?.songs
                            .find((candidate) => candidate.id === song.id)
                            ?.slots.find((slot) => !before.has(slot.id));

                        if (added) {
                            offerUndo({
                                message: `Added ${added.part.name.toLowerCase()} to ${song.title}`,
                                onUndo: () =>
                                    void write({
                                        kind: "rub-out-part",
                                        slotId: added.id,
                                    }),
                            });
                        }
                    });
                }}
            />
        );
    } else if (open?.line === "swap") {
        const slot = song.slots.find(
            (candidate) => candidate.id === open.slotId,
        );

        below = slot ? (
            <SwapToLine
                key={slot.id}
                jamId={jamId}
                slot={slot}
                yourParts={song.slots
                    .filter((candidate) => candidate.person?.kind === "you")
                    .map((candidate) => candidate.part.name)}
                songTitle={song.title}
                onClose={close}
            />
        ) : null;
    } else if (
        open?.line === "slot" &&
        !picksWhoPlays &&
        openSlots.length > 0
    ) {
        below = (
            <AskForPartLine
                key={openSlots.map((slot) => slot.id).join("-")}
                jamId={jamId}
                slots={openSlots}
                songTitle={song.title}
                onClose={close}
            />
        );
    } else if (
        open?.line === "slot" &&
        openSlots.length === 1 &&
        openSlots[0]
    ) {
        const slot = openSlots[0];
        const isPicking =
            open.isPicking === true ||
            (slot.person === null && slot.asks.length === 0);
        const canPickMe =
            slot.person === null &&
            slot.asks.length === 0 &&
            slot.abilities.sign_up;
        // Running the set doesn't skip the clash rule: you swap like anyone else (agreed 2026-12-20).
        const canSwapMe =
            slot.person === null &&
            slot.asks.length === 0 &&
            !slot.abilities.sign_up &&
            slot.abilities.swap_to;

        below = isPicking ? (
            <WhoPlaysLine
                key={slot.id}
                jamId={jamId}
                slot={slot}
                songTitle={song.title}
                onClose={close}
                onMe={
                    canPickMe
                        ? () => {
                              onSignUp(slot);
                              close();
                          }
                        : undefined
                }
                onSwap={
                    canSwapMe
                        ? () =>
                              onOpen({
                                  songId: song.id,
                                  line: "swap",
                                  slotId: slot.id,
                              })
                        : undefined
                }
                canAsk={set.abilities.ask_to_play}
            />
        ) : (
            <SlotChoicesLine
                jamId={jamId}
                slot={slot}
                onPick={() =>
                    onOpen({
                        songId: song.id,
                        line: "slot",
                        slotIds: [slot.id],
                        isPicking: true,
                    })
                }
                onClose={close}
                canAsk={set.abilities.ask_to_play}
            />
        );
    }

    const isSlotOpen = (slot: SheetSlot) =>
        open?.line === "slot" && open.slotIds.includes(slot.id);

    // Someone else took the part whose line you have open: its choices no longer apply, so it closes
    // and says what happened, without assuming you were about to take it (agreed 2026-12-21).
    const lineSlotId =
        open?.line === "slot" && open.slotIds.length === 1
            ? open.slotIds[0]
            : open?.line === "swap"
              ? open.slotId
              : undefined;
    const lineSlot = song.slots.find((slot) => slot.id === lineSlotId);
    useTakenWhileOpen(
        lineSlot,
        lineSlot !== undefined && live.isChanged(lineSlot.id),
        (name) => {
            tell(
                `${name} took ${lineSlot?.part.name.toLowerCase() ?? "that part"} on ${song.title}`,
            );
            close();
        },
    );

    return (
        <SetSongRow
            title={song.title}
            artist={song.artist}
            isOpen={
                isSongShowing ||
                open?.line === "add-part" ||
                open?.line === "take-part-off"
            }
            onTitlePress={() => setIsSongOpen(!isSongOpen)}
            drawer={drawer}
            below={below}
            isSaving={isSaving}
            isTitleHidden={isTitleHidden}
            level={level}
            playedAt={song.played_at}
            isSkipped={song.is_skipped}
            isNow={isNow}
            anchorId={`song-${song.id}`}
            alsoOn={alsoOn}
            note={
                runsSet && isSongShowing ? (
                    <SongNoteLine
                        songTitle={song.title}
                        note={song.note}
                        onSave={(note) =>
                            void write({
                                kind: "note",
                                setSongId: song.id,
                                note,
                            })
                        }
                    />
                ) : song.note ? (
                    <SongNote note={song.note} />
                ) : null
            }
        >
            {song.slots.map((slot) => {
                const state = slotState(slot, set, picksWhoPlays);
                // On the night, a name on a song still to come who hasn't checked in (agreed 2026-12-20).
                const hereNote =
                    isLive &&
                    song.played_at === null &&
                    !song.is_skipped &&
                    slot.person &&
                    slot.person.kind !== "guest" &&
                    slot.person.kind !== "former" &&
                    !slot.person.is_here &&
                    state !== "cant-work"
                        ? "Not here yet"
                        : undefined;
                const part = slot.part.name.toLowerCase();

                if (state === "asked-you") {
                    const yours = slot.asks.find(
                        (ask) => ask.person.kind === "you",
                    );

                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={yours?.asked_by?.name ?? "Someone"}
                            onAnswer={(reply) =>
                                answer(slot, song.title, reply)
                            }
                        />
                    );
                }

                if (state === "asked-for") {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={askedNames(slot.swap_asks)}
                            choices={swapChoices(slot, song.title)}
                        />
                    );
                }

                if (state === "asked") {
                    const names = askedNames(slot.asks);

                    return picksWhoPlays ? (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={names}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`Asked ${names} to play ${part} on ${song.title}`}
                            onPress={() =>
                                onOpen(
                                    isSlotOpen(slot)
                                        ? null
                                        : {
                                              songId: song.id,
                                              line: "slot",
                                              slotIds: [slot.id],
                                          },
                                )
                            }
                        />
                    ) : (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={names}
                        />
                    );
                }

                if (state === "free" && picksWhoPlays) {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`Who's playing ${part} on ${song.title}?`}
                            onPressStart={() =>
                                void queryClient.prefetchQuery(
                                    quickPicksOptions(slot.id),
                                )
                            }
                            onPress={() =>
                                onOpen(
                                    isSlotOpen(slot)
                                        ? null
                                        : {
                                              songId: song.id,
                                              line: "slot",
                                              slotIds: [slot.id],
                                          },
                                )
                            }
                        />
                    );
                }

                // A part that clashes with yours offers a swap instead (agreed 2026-12-20).
                if (
                    state === "free" &&
                    !slot.abilities.sign_up &&
                    slot.abilities.swap_to
                ) {
                    const isSwapOpen =
                        open?.line === "swap" && open.slotId === slot.id;

                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            isOpen={isSwapOpen}
                            actionLabel={`Swap to ${part} on ${song.title}`}
                            onPress={() =>
                                onOpen(
                                    isSwapOpen
                                        ? null
                                        : {
                                              songId: song.id,
                                              line: "swap",
                                              slotId: slot.id,
                                          },
                                )
                            }
                        />
                    );
                }

                if (state === "free") {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            actionLabel={
                                slot.abilities.sign_up
                                    ? `Sign up for ${part} on ${song.title}`
                                    : undefined
                            }
                            onPress={
                                slot.abilities.sign_up
                                    ? () => onSignUp(slot)
                                    : undefined
                            }
                        />
                    );
                }

                if (state === "you" && slot.abilities.take_name_off) {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            note={hereNote}
                            actionLabel={`Take your name off ${part} on ${song.title}`}
                            onPress={() => onTakeOff(slot)}
                        />
                    );
                }

                const problem =
                    state === "cant-work" ? `Not ${word}` : undefined;
                const isWaiting = slot.swap_asks.length > 0;
                const openSlot = () =>
                    onOpen(
                        isSlotOpen(slot)
                            ? null
                            : {
                                  songId: song.id,
                                  line: "slot",
                                  slotIds: [slot.id],
                              },
                    );

                if (picksWhoPlays && slot.person !== null) {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={slot.person.name}
                            problem={problem}
                            note={hereNote}
                            isWaiting={isWaiting}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`${slot.person.name} on ${part}, ${song.title}`}
                            onPress={openSlot}
                        />
                    );
                }

                if (slot.person !== null && canOpenSwapLine([slot])) {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={slot.person.name}
                            problem={problem}
                            note={hereNote}
                            isWaiting={isWaiting}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`${slot.person.name} on ${part}, ${song.title}: ask for ${part}`}
                            onPress={openSlot}
                        />
                    );
                }

                return (
                    <Slot
                        key={slot.id}
                        part={slot.part.name}
                        shortPart={slot.part.short_name}
                        isChanged={live.isChanged(slot.id)}
                        state={state}
                        name={slot.person?.name}
                        problem={problem}
                        note={hereNote}
                        isWaiting={isWaiting}
                    />
                );
            })}
        </SetSongRow>
    );
}

/**
 * One jam's sheet: when and who's hosting, "Are you going?", and its sets. On the jam's day the Now
 * strip sits on top (a column beside the sheet on a wide screen), each set says where it is in the
 * running order. Sets fold to their cards (see startsOpen).
 */
export type SetFilter = "all" | "yours" | "mine" | "open";

const isYours = (set: SheetSet) =>
    set.owner.kind === "you" ||
    set.helpers.some((helper) => helper.kind === "you") ||
    set.songs.some((song) =>
        song.slots.some((slot) => slot.person?.kind === "you"),
    );
const isOpenSlot = (slot: SheetSlot) =>
    slot.person === null && slot.asks.length === 0;

/**
 * The songs a filter keeps on a set (agreed 2026-12-24): You're on keeps your songs (all of them on a
 * set you run with none of your own), Parts you play keeps songs with an open part you play, Open
 * parts songs with any open part. Null: the set isn't shown at all.
 */
function songsFor(
    set: SheetSet,
    filter: SetFilter,
    yourPartIds: number[],
): SheetSong[] | null {
    if (filter === "all") {
        return set.songs;
    }

    if (filter === "yours") {
        const yours = set.songs.filter((song) =>
            song.slots.some((slot) => slot.person?.kind === "you"),
        );

        return yours.length > 0 ? yours : isYours(set) ? set.songs : null;
    }

    if (!set.is_taking_names) {
        return null;
    }

    const kept = set.songs.filter((song) =>
        song.slots.some(
            (slot) =>
                isOpenSlot(slot) &&
                (filter === "open" || yourPartIds.includes(slot.part.id)),
        ),
    );

    return kept.length > 0 ? kept : null;
}

/**
 * All sets · You're on · Parts you play · Open parts, as pills like the ones on Sets (agreed
 * 2026-12-24). Shown once there's more than one set; the last two only while the jam takes names.
 */
function SetFilterPills({
    sets,
    filter,
    onChange,
    canSignUp,
    yourPartIds,
    isListOnWide = false,
}: {
    sets: SheetSet[];
    filter: SetFilter;
    onChange: (filter: SetFilter) => void;
    canSignUp: boolean;
    yourPartIds: number[];
    isListOnWide?: boolean;
}) {
    const count = (each: SetFilter) =>
        sets.filter((set) => songsFor(set, each, yourPartIds) !== null).length;
    const pills: FilterPill<SetFilter>[] = [
        { value: "all", label: "All sets", count: sets.length },
        { value: "yours", label: "You’re on", count: count("yours") },
        ...(canSignUp
            ? [
                  {
                      value: "mine" as const,
                      label: "Parts you play",
                      count: yourPartIds.length > 0 ? count("mine") : undefined,
                  },
                  {
                      value: "open" as const,
                      label: "Open parts",
                      count: count("open"),
                  },
              ]
            : []),
    ];

    return (
        <FilterPills
            label="Show"
            pills={pills}
            value={filter}
            onChange={onChange}
            isListOnWide={isListOnWide}
        />
    );
}

/** Under the pills with Parts you play: which parts it's looking for, or how to say what you play. */
function YourPartsNote({ parts }: { parts: { id: number; name: string }[] }) {
    if (parts.length === 0) {
        return (
            <div className="paper rounded-[4px] px-4 py-3">
                <h2 className="text-body font-bold">What do you play?</h2>
                <p className="text-detail text-muted">
                    Pick your parts and this shows the open ones on every set.
                </p>
                <div className="mt-3 flex justify-end">
                    <Link to="/you/about" className={filledButton}>
                        Choose your parts
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <p className="-mt-2 text-detail text-desk-muted">
            Showing {listInWords(parts.map((part) => part.name.toLowerCase()))},
            the parts you play.{" "}
            <Link
                to="/you/about"
                className="font-semibold text-desk-ink underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                Change
            </Link>
        </p>
    );
}

export function JamSheetView({
    jamId,
    filter: filterInAddress,
    onFilterChange,
    startSetRequest = 0,
    top,
}: {
    jamId: number;
    /** The page's top row (‹ Jams), which goes in the jam's column on a laptop. */
    top?: ReactNode;
    filter?: SetFilter;
    onFilterChange?: (filter: SetFilter) => void;
    /** Goes up each time the page's + is tapped: opens "+ Start a new set". */
    startSetRequest?: number;
}) {
    const { data: sheet, dataUpdatedAt } = useSuspenseQuery(
        jamQueryOptions(jamId),
    );
    const navigate = useNavigate();
    const { offerUndo, tell } = useUndo();
    const [open, setOpen] = useState<OpenLine | null>(null);
    useKeepTappedInPlace(open);
    const [localFilter, setLocalFilter] = useState<SetFilter>("all");
    const [newSetId, setNewSetId] = useState<number | null>(null);
    // A blank set waiting for Start set; nothing is saved until then (agreed 2026-12-21).
    const [isStartingSet, setIsStartingSet] = useState(false);
    useEffect(() => {
        if (startSetRequest > 0) {
            setIsStartingSet(true);
        }
    }, [startSetRequest]);
    const { data: me } = useQuery(meQueryOptions());
    // Sets tapped open or folded, against how they start (see startsOpen).
    const [flipped, setFlipped] = useState<number[]>([]);
    // The one set whose cog is on, for the host or an admin choosing who plays on someone else's set.
    const [editingSetId, setEditingSetId] = useState<number | null>(null);
    const setWrite = useSetWrite(sheet.id, tell);
    const signUp = useSignUp(sheet.id, tell);
    const takeNameOff = useTakeNameOff(sheet.id, tell);
    const setAttendance = useSetAttendance(sheet.id, tell);
    const unlessChanged = useUndoUnlessChanged(sheet.id, tell);
    const tonight = tonightBySet(sheet);
    const isLive = sheet.status === "in_session";
    const now = sheet.tonight?.now ?? null;
    const hasScrolled = useRef(false);

    // An old link to one set on the jam (`#set-{id}`, from before every set had a page) opens that set's
    // page instead. Only the address the page opened with counts.
    const arrivedAt = useRef(window.location.hash);

    useEffect(() => {
        const linked = /^#set-(\d+)$/.exec(arrivedAt.current);
        arrivedAt.current = "";

        if (linked) {
            void navigate({
                to: "/sets/$setId",
                params: { setId: Number(linked[1]) },
                replace: true,
            });
        }
    }, [navigate]);

    // While the jam is on, go to the set that's on now.
    useEffect(() => {
        if (hasScrolled.current || now?.set_id === undefined) {
            return;
        }

        hasScrolled.current = true;
        document
            .getElementById(`set-${now.set_id}`)
            ?.scrollIntoView?.({ block: "start" });
    }, [now]);

    const takeOff = (song: SheetSong, slot: SheetSlot) => {
        takeNameOff.mutate({ slotId: slot.id });
        setOpen(null);
        offerUndo({
            message: `Removed you from ${slot.part.name.toLowerCase()} on ${song.title}`,
            onUndo: unlessChanged(slot.id, null, () =>
                signUp.mutate({ slotId: slot.id }),
            ),
        });
    };

    const flip = (setId: number) =>
        setFlipped((sets) =>
            sets.includes(setId)
                ? sets.filter((id) => id !== setId)
                : [...sets, setId],
        );

    // Both copies of a song that's on twice say so, until one comes off; a finished jam is history.
    const alsoOnFor = (set: SheetSet, song: SheetSong) => {
        const others =
            sheet.status === "finished"
                ? []
                : otherSetsWith(sheet, song.song_id, set.id);

        return others.length > 0
            ? `Also on ${listInWords(others.map((other) => other.set.name))}`
            : null;
    };

    /**
     * With three or more sets every set starts folded to its card, so the list is the way in; with one
     * or two they start open (agreed 2026-12-24). While the jam is on, the set on now starts open and
     * the ones it has moved past start folded. A set just started stays open.
     */
    const startsOpen = (set: SheetSet) => {
        const state = tonight.get(set.id)?.state;

        if (set.id === newSetId) {
            return true;
        }

        if (isLive && (state === "played" || state === "skipped")) {
            return false;
        }

        if (isLive && state === "on_now") {
            return true;
        }

        return sheet.sets.length < 3;
    };
    // Under a filter every set it keeps starts open, showing only the songs it keeps.
    const isOpen = (set: SheetSet) =>
        (filter === "all" && term === "" ? startsOpen(set) : true) !==
        flipped.includes(set.id);
    // From the running order, before the strip scrolls to it: open it if it's folded.
    const goToSet = (setId: number) => {
        const set = sheet.sets.find((candidate) => candidate.id === setId);

        if (set && !isOpen(set)) {
            flip(setId);
        }
    };

    // Featured sets show first in the list; the running order (and "3rd up") stays as it is (agreed 2026-12-21).
    const listed = [
        ...sheet.sets.filter((set) => set.is_featured),
        ...sheet.sets.filter((set) => !set.is_featured),
    ];
    const canSignUp = sheet.is_taking_names && sheet.status !== "finished";
    const asked: SetFilter =
        sheet.sets.length > 1 ? (filterInAddress ?? localFilter) : "all";
    // Parts you play and Open parts only while the jam takes names.
    const filter: SetFilter =
        !canSignUp && (asked === "mine" || asked === "open") ? "all" : asked;
    const changeFilter = (next: SetFilter) => {
        // Each filter opens the sets it keeps, so taps from before start again.
        setFlipped([]);

        if (onFilterChange) {
            onFilterChange(next);
        } else {
            setLocalFilter(next);
        }
    };
    // Find a set or a song, from three sets up: set names, who runs them, song titles and artists.
    const [search, setSearch] = useState("");
    const term = search.trim().toLowerCase();
    const changeSearch = (next: string) => {
        setFlipped([]);
        setSearch(next);
    };
    const yourParts = me?.parts ?? [];
    const yourPartIds = yourParts.map((part) => part.id);
    const songsShown = (set: SheetSet) => {
        if (set.id === newSetId) {
            return set.songs;
        }

        const kept = songsFor(set, filter, yourPartIds);

        if (
            kept === null ||
            term === "" ||
            [
                set.name,
                set.owner.name,
                ...set.helpers.map((helper) => helper.name),
            ].some((words) => words.toLowerCase().includes(term))
        ) {
            return kept;
        }

        const found = kept.filter((song) =>
            `${song.title} ${song.artist ?? ""}`.toLowerCase().includes(term),
        );

        return found.length > 0 ? found : null;
    };
    const shown = listed.filter((set) => songsShown(set) !== null);

    const canStartSet =
        sheet.abilities.start_set && sheet.status !== "finished";
    // On a laptop, a jam that isn't on tonight is two columns: the jam on the left, its sets and songs
    // on the right (agreed 2026-12-29, board F of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu).
    // On phones both columns step aside (`contents`) and `order` keeps the order it always had.
    const isTwoColumns = sheet.tonight === null;
    const column = isTwoColumns
        ? "contents lg:flex lg:flex-col lg:gap-4"
        : "contents";
    // Laid out in one list on phones: the jam, then "Sets and songs", then search and filters, then the sets.
    const inPlace = (place: "heading" | "controls" | "sets") =>
        cn(
            { heading: "order-1", controls: "order-2", sets: "order-3" }[place],
            isTwoColumns && "lg:order-none",
        );
    const sheetColumn = (
        <div
            className={cn(
                "flex flex-col gap-4",
                isTwoColumns &&
                    "lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-x-8",
            )}
        >
            <div className={column}>
                {isTwoColumns ? top : null}
                <ConnectionNotice updatedAt={dataUpdatedAt} />
                <JamHeader
                    sheet={sheet}
                    tonightLine={
                        sheet.tonight === null ? null : (
                            <TonightLine sheet={sheet} />
                        )
                    }
                >
                    {/* On the night "Are you going?" becomes "Are you here?", with who's here under it (agreed 2026-12-20). */}
                    {sheet.door !== null ? (
                        <div className="flex flex-col gap-3 border-t border-rule pt-3">
                            <AreYouHere sheet={sheet} />
                            <WhosHere sheet={sheet} />
                        </div>
                    ) : (
                        <GoingLine
                            jamId={sheet.id}
                            from={sheet.name}
                            answer={sheet.your_attendance}
                            going={sheet.going}
                            isFinished={sheet.status === "finished"}
                            canAnswer={sheet.abilities.set_attendance}
                            onChange={(answer) => setAttendance.mutate(answer)}
                            arrivingAt={sheet.your_arriving_at}
                            startTime={sheet.start_time}
                            endTime={sheet.end_time}
                        />
                    )}
                </JamHeader>

                {sheet.sets.length >= 3 ? (
                    <div className={inPlace("controls")}>
                        <SearchBox
                            label="Find a set or a song"
                            value={search}
                            onChange={changeSearch}
                            placeholder="Find a set or a song"
                        />
                    </div>
                ) : null}
                {sheet.sets.length > 1 ? (
                    <div className={inPlace("controls")}>
                        <SetFilterPills
                            sets={sheet.sets}
                            filter={filter}
                            onChange={changeFilter}
                            canSignUp={canSignUp}
                            yourPartIds={yourPartIds}
                            isListOnWide={isTwoColumns}
                        />
                    </div>
                ) : null}
                {canStartSet && isTwoColumns && !isStartingSet ? (
                    <button
                        type="button"
                        onClick={() => setIsStartingSet(true)}
                        className={cn(
                            filledButton,
                            "hidden w-full gap-2 lg:inline-flex",
                        )}
                    >
                        <PlusIcon className="size-5" aria-hidden="true" />
                        Start a new set
                    </button>
                ) : null}
            </div>

            <div className={cn(column, isTwoColumns && "lg:pt-11")}>
                {/* Between the jam's details and its sets (agreed 2026-12-29, mock-up https://claude.ai/artifact/5ePejczAdDEfyiHikhQsWj).
                On a laptop, level with the jam's title. */}
                <div className={inPlace("heading")}>
                    <DeskHeading id="jam-sets">Sets and songs</DeskHeading>
                </div>
                <div className={cn("flex flex-col gap-4", inPlace("sets"))}>
                    {filter === "mine" ? (
                        <YourPartsNote parts={yourParts} />
                    ) : null}

                    {sheet.sets.length === 0 ? (
                        <p className="text-body text-desk-muted">
                            {sheet.status === "finished"
                                ? "Nothing was written on this sheet."
                                : "No sets on this sheet yet."}
                        </p>
                    ) : null}

                    {term !== "" && shown.length === 0 ? (
                        <p className="text-body text-desk-muted">
                            Nothing on this jam matches “{search.trim()}”.
                        </p>
                    ) : null}

                    {term === "" &&
                    filter !== "all" &&
                    shown.length === 0 &&
                    !(filter === "mine" && yourParts.length === 0) ? (
                        <p className="text-body text-desk-muted">
                            {filter === "yours"
                                ? "You’re not on any sets yet."
                                : filter === "mine"
                                  ? "No open parts you play right now."
                                  : "No open parts. Every part has someone."}
                        </p>
                    ) : null}

                    {shown.map((actual) => {
                        // Someone else's set is changed from its own page (Edit there); here the host or an admin can
                        // only choose who plays, under the set's cog (agreed 2026-12-24).
                        const set = asShown(actual, false);
                        const isEditingSet =
                            editingSetId === set.id && set.edit_as !== null;
                        const keptIds = (songsShown(actual) ?? []).map(
                            (song) => song.id,
                        );

                        return (
                            <div
                                key={set.id}
                                id={`set-${set.id}`}
                                className={
                                    sheet.tonight
                                        ? "scroll-mt-20 lg:scroll-mt-4"
                                        : "scroll-mt-4"
                                }
                            >
                                <Arrives>
                                    <SetOnSheet
                                        level={3}
                                        jamId={sheet.id}
                                        set={set}
                                        isJamTakingNames={
                                            sheet.is_taking_names &&
                                            sheet.status !== "finished"
                                        }
                                        tonight={tonight.get(set.id)}
                                        openLink={
                                            <OpenSetLink
                                                set={set}
                                                from={sheet.name}
                                            />
                                        }
                                        isOpen={isOpen(set)}
                                        onToggle={() => {
                                            flip(set.id);
                                            setEditingSetId(null);
                                        }}
                                        isEditing={isEditingSet}
                                        onEditingChange={(isEditing) => {
                                            setEditingSetId(
                                                isEditing ? set.id : null,
                                            );
                                            setOpen(null);
                                        }}
                                    >
                                        {set.songs
                                            .filter((song) =>
                                                keptIds.includes(song.id),
                                            )
                                            .map((song) => (
                                                <SongOnSheet
                                                    key={song.id}
                                                    jamId={sheet.id}
                                                    set={set}
                                                    song={song}
                                                    open={
                                                        open?.songId === song.id
                                                            ? open
                                                            : null
                                                    }
                                                    onOpen={setOpen}
                                                    onSignUp={(slot) =>
                                                        signUp.mutate({
                                                            slotId: slot.id,
                                                        })
                                                    }
                                                    onTakeOff={(slot) =>
                                                        takeOff(song, slot)
                                                    }
                                                    isNow={
                                                        now?.set_song_id ===
                                                        song.id
                                                    }
                                                    isLive={isLive}
                                                    goingWord={goingWord(sheet)}
                                                    alsoOn={alsoOnFor(
                                                        set,
                                                        song,
                                                    )}
                                                    isEditingWhoPlays={
                                                        isEditingSet
                                                    }
                                                    level={4}
                                                />
                                            ))}
                                    </SetOnSheet>
                                </Arrives>
                            </div>
                        );
                    })}
                    {term === "" &&
                    filter !== "all" &&
                    sheet.sets.length > 0 ? (
                        // What the filter hides, and the way back (agreed 2026-12-26).
                        <FilteredNote
                            words={`Showing ${filter === "yours" ? "sets you’re on" : filter === "mine" ? "parts you play" : "open parts"}: ${shown.length} of ${sheet.sets.length}.`}
                            action="See all sets"
                            onAction={() => changeFilter("all")}
                        />
                    ) : null}

                    {canStartSet ? (
                        isStartingSet ? (
                            <NewSetCard
                                suggestedName={
                                    me ? `${me.name}'s set` : "Your set"
                                }
                                actionLabel="Start set"
                                isSaving={setWrite.isPending}
                                onCancel={() => setIsStartingSet(false)}
                                onSave={(name) =>
                                    void setWrite
                                        .mutateAsync({ kind: "start", name })
                                        .then((set) => {
                                            setIsStartingSet(false);

                                            // Straight to its page to add songs (agreed 2026-12-22).
                                            if (set) {
                                                setNewSetId(set.id);
                                                offerUndo({
                                                    message: `Started ${set.name}`,
                                                    onUndo: () =>
                                                        setWrite.mutate({
                                                            kind: "rub-out-set",
                                                            setId: set.id,
                                                        }),
                                                });
                                                void navigate({
                                                    to: "/sets/$setId",
                                                    params: { setId: set.id },
                                                    state: cameFrom(sheet.name),
                                                });
                                            }
                                        })
                                        .catch(() => null)
                                }
                            />
                        ) : (
                            <button
                                type="button"
                                onClick={() => setIsStartingSet(true)}
                                className={cn(
                                    "min-h-14 rounded-[4px] border-[1.5px] border-dashed border-desk-action/70 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink",
                                    isTwoColumns && "lg:hidden",
                                )}
                            >
                                + Start a new set
                            </button>
                        )
                    ) : null}

                    <FinishJam sheet={sheet} />
                </div>
            </div>
        </div>
    );

    return (
        <LiveSheetProvider
            jamId={sheet.id}
            me={me ? { id: me.id, name: me.name } : undefined}
        >
            <SettledAfterFirstShow>
                {sheet.tonight === null ? (
                    sheetColumn
                ) : (
                    <>
                        {top}
                        <SheetWithNowStrip sheet={sheet} onGoToSet={goToSet}>
                            {sheetColumn}
                        </SheetWithNowStrip>
                    </>
                )}
            </SettledAfterFirstShow>
        </LiveSheetProvider>
    );
}

/** "Open set ›" on a set on the sheet: its own page, where the set itself is changed (agreed 2026-12-23). */
/** "Manage set ›" on sets you can change (or the host or an admin can), "View set ›" on others (agreed 2026-12-23). */
function OpenSetLink({ set, from }: { set: SheetSet; from: string }) {
    const canManage =
        set.abilities.manage ||
        set.abilities.leave ||
        set.abilities.feature ||
        set.edit_as !== null;

    return (
        <Link
            to="/sets/$setId"
            params={{ setId: set.id }}
            state={cameFrom(from)}
            aria-label={`${canManage ? "Manage" : "View"} ${set.name}`}
            className={rowTap}
        >
            <RowWords title={`${canManage ? "Manage" : "View"} set`} />
            <RowSign kind="page" />
        </Link>
    );
}
