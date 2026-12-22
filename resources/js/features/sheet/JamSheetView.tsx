import { useIsMutating, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useKeepTappedInPlace } from '@/lib/useKeepTappedInPlace';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { XMarkIcon } from '@heroicons/react/20/solid';
import { initialsOf } from '@/components/PersonChip';
import { SetSongRow } from '@/components/SetSongRow';
import { SongLinks } from '@/components/SongLinks';
import { Slot, type SlotState } from '@/components/Slot';
import { useUndo } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { Arrives, SettledAfterFirstShow } from '@/lib/motion';
import { listInWords } from '@/lib/words';
import { JamHeader } from './JamHeader';
import { useSetWrite, type SetWrite } from './setQueries';
import { AddPartLine, Line, LineButton } from './SetLines';
import { NewSetCard } from './NewSetCard';
import { SetOnSheet } from './SetOnSheet';
import { askedNames, quickPicksOptions } from './whoPlays';
import { AskForPartLine, canOpenSwapLine, useSwapChoices } from './SwapLines';
import { SlotChoicesLine, SwapToLine, useAnswerAsk, WhoPlaysLine } from './WhoPlaysLines';
import { FinishJam } from './FinishJam';
import { SheetWithNowStrip } from './NowStrip';
import { freePartsOf } from './freeParts';
import { otherSetsWith } from './sameSong';
import { tonightBySet } from './tonight';
import { asShown } from './editAs';
import { ConnectionNotice } from './ConnectionNotice';
import { LiveSheetProvider, useLiveSheet, useTakenWhileOpen } from './liveSheet';
import { SongNote, SongNoteLine } from './SongNote';
import { AreYouHere, WhosHere } from './WhosHere';
import {
    isSavingSlot,
    jamQueryOptions,
    useUndoUnlessChanged,
    useSetAttendance,
    useSignUp,
    useTakeNameOff,
    type Attendance,
    type JamSheet,
    type SheetSet,
    type SheetSlot,
    type SheetSong,
} from './queries';

function slotState(slot: SheetSlot, set: SheetSet): SlotState {
    if (slot.asks.some((ask) => ask.person.kind === 'you')) {
        return 'asked-you';
    }

    if (slot.person === null && slot.asks.length > 0) {
        return 'asked';
    }

    // The people running a set choose who plays whether or not it's taking names (a planned set never is).
    if (slot.person === null) {
        return slot.abilities.sign_up || set.is_taking_names || set.abilities.manage ? 'free' : 'not-taking-names';
    }

    if (slot.person.kind === 'you') {
        return slot.swap_asks.length > 0 ? 'asked-for' : 'you';
    }

    return slot.person.attendance === 'not_coming' ? 'cant-work' : 'someone';
}

/** A few faces beside a count: "(S)(P)(L) 14 going". */
function Faces({ people }: { people: JamSheet['going']['faces'] }) {
    if (people.length === 0) {
        return null;
    }

    return (
        <span className="inline-flex" aria-hidden="true">
            {people.map((person, index) => (
                <span
                    key={person.id}
                    className={cn(
                        'grid size-5 place-items-center rounded-full bg-others text-[10px] font-bold text-white outline-2 outline-surface',
                        index > 0 && '-ml-1.5',
                    )}
                >
                    {initialsOf(person.name)}
                </span>
            ))}
        </span>
    );
}

/**
 * "Are you going?" is the one thing to do at the top of a jam, so it's the boldest thing until it's
 * answered: Going filled, Not going plain. Answered, it folds to one line with who else is going and a
 * small Change (agreed 2026-12-22, "not an ePOS handheld").
 */
function GoingLine({ sheet, onChange }: { sheet: JamSheet; onChange: (status: Attendance) => void }) {
    const [isChanging, setIsChanging] = useState(false);
    const answer = sheet.your_attendance === 'coming' || sheet.your_attendance === 'not_coming' ? sheet.your_attendance : null;
    const { count, faces } = sheet.going;
    const others = (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Faces people={faces} />
            {count > 0 ? `${count} ${sheet.status === 'finished' ? 'went' : 'going'}` : 'Nobody’s said yet'}
        </span>
    );

    if (!sheet.abilities.set_attendance) {
        return count > 0 ? <div className="flex min-h-10 items-center border-t border-rule pt-2">{others}</div> : null;
    }

    if (answer !== null && !isChanging) {
        return (
            <div
                className="flex min-h-11 items-center gap-2 border-t border-rule pt-2 text-[13.5px] whitespace-nowrap"
                role="group"
                aria-label="Are you going?"
            >
                <span className={cn('font-semibold', answer === 'coming' ? 'text-you-ink' : 'text-muted')}>
                    {answer === 'coming' ? '✓ Going' : 'Not going'}
                </span>
                <span className="text-muted" aria-hidden="true">
                    ·
                </span>
                {others}
                <button
                    type="button"
                    onClick={() => setIsChanging(true)}
                    className="ml-auto min-h-10 text-[13px] text-muted underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
                >
                    Change
                </button>
            </div>
        );
    }

    const pick = (status: Attendance) => {
        setIsChanging(false);
        onChange(status);
    };

    return (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-2.5" role="group" aria-label="Are you going?">
            <span className="text-[15px] font-semibold">Are you going?</span>
            <span className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    aria-pressed={answer === 'coming'}
                    onClick={() => pick('coming')}
                    className="min-h-11 rounded-[4px] bg-action px-5 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    Going
                </button>
                <button
                    type="button"
                    aria-pressed={answer === 'not_coming'}
                    onClick={() => pick('not_coming')}
                    className="min-h-11 px-3 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    Not going
                </button>
            </span>
            {others}
        </div>
    );
}

/** Which line is open under a song: the song's own line, adding a part, or a slot (to choose who plays, or ask for it). */
export type OpenLine =
    | { songId: number; line: 'add-part' | 'take-part-off' }
    | { songId: number; line: 'slot'; slotIds: number[]; isPicking?: boolean }
    | { songId: number; line: 'swap'; slotId: number };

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
    /** The jam is on, so played and skipped songs shrink to their name. */
    isLive?: boolean;
    /** "Also on Priya's set": another set at this jam has the same song. */
    alsoOn?: string | null;
    /** Just the notes and their lines, for a song opened on a Sets page card. */
    isTitleHidden?: boolean;
};

/** The rarer tools on an open song: small underlined words, quieter than its links and its parts. */
function ToolWord({ children, onClick, tone }: { children: ReactNode; onClick: () => void; tone?: 'you' | 'problem' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'inline-flex min-h-10 items-center text-[13px] font-medium underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink',
                tone === 'you' ? 'font-semibold text-you-ink' : tone === 'problem' ? 'text-problem' : 'text-muted',
            )}
        >
            {children}
        </button>
    );
}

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
    alsoOn = null,
    isTitleHidden = false,
}: SongProps) {
    const { offerUndo, tell } = useUndo();
    const queryClient = useQueryClient();
    const [isSongOpen, setIsSongOpen] = useState(false);
    const live = useLiveSheet();
    const setWrite = useSetWrite(jamId, tell);
    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);
    const runsSet = set.abilities.manage;
    const close = () => onOpen(null);
    const openSlots = open?.line === 'slot' ? song.slots.filter((slot) => open.slotIds.includes(slot.id)) : [];
    const answer = useAnswerAsk(jamId);
    const swapChoices = useSwapChoices(jamId);
    const slotIds = song.slots.map((slot) => slot.id);
    const isSaving = useIsMutating({ predicate: (mutation) => isSavingSlot(mutation, slotIds) }) > 0;

    const rubOutPart = (slot: SheetSlot) => {
        void write({ kind: 'rub-out-part', slotId: slot.id });
        offerUndo({
            message: `Removed ${slot.part.name.toLowerCase()} from ${song.title}`,
            onUndo: () => void write({ kind: 'restore-part', slotId: slot.id }),
        });
        close();
    };

    // Open, a song shows Lyrics · Tab · Play, then the tools for the people running the set. Several can
    // be open at once. On a Sets card the card's own row opens the song, so it shows open with no ✕.
    const isSongShowing = isTitleHidden || isSongOpen;
    const tickOff = () => {
        const played = song.played_at === null;
        void write({ kind: 'tick-off', setSongId: song.id, played });
        offerUndo({
            message: played ? `${song.title} ticked off as played` : `${song.title} unticked`,
            onUndo: () => void write({ kind: 'tick-off', setSongId: song.id, played: !played }),
        });
    };
    const drawer = isSongShowing ? (
        <div
            className="line-open flex flex-col pb-1"
            role="group"
            aria-label={runsSet ? `${song.title}: lyrics, tab, play and changes` : `${song.title}: lyrics, tab and play`}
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
            {set.abilities.tick_off || runsSet ? (
                <div className="-mt-1 flex w-full flex-wrap gap-x-4">
                    {set.abilities.tick_off ? (
                        <ToolWord tone={song.played_at === null ? 'you' : undefined} onClick={tickOff}>
                            {song.played_at === null ? '✓ Played' : 'Not played after all'}
                        </ToolWord>
                    ) : null}
                    {runsSet ? (
                        <>
                            <ToolWord onClick={() => onOpen({ songId: song.id, line: 'add-part' })}>+ Add a part</ToolWord>
                            {song.slots.length > 0 ? (
                                <ToolWord onClick={() => onOpen({ songId: song.id, line: 'take-part-off' })}>− Remove a part</ToolWord>
                            ) : null}
                            <ToolWord
                                tone="problem"
                                onClick={() => {
                                    void write({ kind: 'rub-out-song', setSongId: song.id });
                                    offerUndo({
                                        message: `Deleted ${song.title}`,
                                        onUndo: () => void write({ kind: 'restore-song', setSongId: song.id }),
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

    if (open?.line === 'take-part-off') {
        below = (
            <Line label={`Remove which part from ${song.title}?`}>
                {song.slots.map((slot) => (
                    <LineButton key={slot.id} tone="problem" label={`Remove ${slot.part.name.toLowerCase()}`} onClick={() => rubOutPart(slot)}>
                        {slot.part.name}
                        {slot.person ? <span className="ml-1 font-normal text-muted">({slot.person.kind === 'you' ? 'you' : slot.person.name})</span> : null}
                    </LineButton>
                ))}
                <LineButton onClick={close}>Cancel</LineButton>
            </Line>
        );
    } else if (open?.line === 'add-part') {
        below = (
            <AddPartLine
                songTitle={song.title}
                onClose={close}
                onAdd={(part) => {
                    const before = new Set(song.slots.map((slot) => slot.id));

                    void write({ kind: 'add-part', setSongId: song.id, ...part }).then((updated) => {
                        const added = updated?.songs.find((candidate) => candidate.id === song.id)?.slots.find((slot) => !before.has(slot.id));

                        if (added) {
                            offerUndo({
                                message: `Added ${added.part.name.toLowerCase()} to ${song.title}`,
                                onUndo: () => void write({ kind: 'rub-out-part', slotId: added.id }),
                            });
                        }
                    });
                }}
            />
        );
    } else if (open?.line === 'swap') {
        const slot = song.slots.find((candidate) => candidate.id === open.slotId);

        below = slot ? (
            <SwapToLine
                key={slot.id}
                jamId={jamId}
                slot={slot}
                yourParts={song.slots.filter((candidate) => candidate.person?.kind === 'you').map((candidate) => candidate.part.name)}
                songTitle={song.title}
                onClose={close}
            />
        ) : null;
    } else if (open?.line === 'slot' && !runsSet && openSlots.length > 0) {
        below = <AskForPartLine key={openSlots.map((slot) => slot.id).join('-')} jamId={jamId} slots={openSlots} songTitle={song.title} onClose={close} />;
    } else if (open?.line === 'slot' && openSlots.length === 1 && openSlots[0]) {
        const slot = openSlots[0];
        const isPicking = open.isPicking === true || (slot.person === null && slot.asks.length === 0);
        const canPickMe = slot.person === null && slot.asks.length === 0 && slot.abilities.sign_up;
        // Running the set doesn't skip the clash rule: you swap like anyone else (agreed 2026-12-20).
        const canSwapMe = slot.person === null && slot.asks.length === 0 && !slot.abilities.sign_up && slot.abilities.swap_to;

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
                onSwap={canSwapMe ? () => onOpen({ songId: song.id, line: 'swap', slotId: slot.id }) : undefined}
                canAsk={set.abilities.ask_to_play}
            />
        ) : (
            <SlotChoicesLine
                jamId={jamId}
                slot={slot}
                onPick={() => onOpen({ songId: song.id, line: 'slot', slotIds: [slot.id], isPicking: true })}
                onRubOut={() => rubOutPart(slot)}
                onClose={close}
                canAsk={set.abilities.ask_to_play}
            />
        );
    }

    const isSlotOpen = (slot: SheetSlot) => open?.line === 'slot' && open.slotIds.includes(slot.id);

    // Someone else took the part whose line you have open: its choices no longer apply, so it closes
    // and says what happened, without assuming you were about to take it (agreed 2026-12-21).
    const lineSlotId = open?.line === 'slot' && open.slotIds.length === 1 ? open.slotIds[0] : open?.line === 'swap' ? open.slotId : undefined;
    const lineSlot = song.slots.find((slot) => slot.id === lineSlotId);
    useTakenWhileOpen(lineSlot, lineSlot !== undefined && live.isChanged(lineSlot.id), (name) => {
        tell(`${name} took ${lineSlot?.part.name.toLowerCase() ?? 'that part'} on ${song.title}`);
        close();
    });

    return (
        <SetSongRow
            title={song.title}
            artist={song.artist}
            isOpen={isSongShowing || open?.line === 'add-part' || open?.line === 'take-part-off'}
            onTitlePress={() => setIsSongOpen(!isSongOpen)}
            drawer={drawer}
            below={below}
            isSaving={isSaving}
            isTitleHidden={isTitleHidden}
            playedAt={song.played_at}
            isSkipped={song.is_skipped}
            isNow={isNow}
            isPast={isLive && (song.played_at !== null || song.is_skipped)}
            alsoOn={alsoOn}
            note={
                runsSet && isSongShowing ? (
                    <SongNoteLine songTitle={song.title} note={song.note} onSave={(note) => void write({ kind: 'note', setSongId: song.id, note })} />
                ) : song.note ? (
                    <SongNote note={song.note} />
                ) : null
            }
        >
            {song.slots.map((slot) => {
                const state = slotState(slot, set);
                // On the night, a name on a song still to come who hasn't checked in (agreed 2026-12-20).
                const hereNote =
                    isLive &&
                    song.played_at === null &&
                    !song.is_skipped &&
                    slot.person &&
                    slot.person.kind !== 'guest' &&
                    slot.person.kind !== 'former' &&
                    !slot.person.is_here &&
                    state !== 'cant-work'
                        ? 'Not here yet'
                        : undefined;
                const part = slot.part.name.toLowerCase();

                if (state === 'asked-you') {
                    const yours = slot.asks.find((ask) => ask.person.kind === 'you');

                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={yours?.asked_by?.name ?? 'Someone'}
                            onAnswer={(reply) => answer(slot, song.title, reply)}
                        />
                    );
                }

                if (state === 'asked-for') {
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

                if (state === 'asked') {
                    const names = askedNames(slot.asks);

                    return runsSet ? (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            name={names}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`Asked ${names} to play ${part} on ${song.title}`}
                            onPress={() => onOpen(isSlotOpen(slot) ? null : { songId: song.id, line: 'slot', slotIds: [slot.id] })}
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

                if (state === 'free' && runsSet) {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            isOpen={isSlotOpen(slot)}
                            actionLabel={`Who's playing ${part} on ${song.title}?`}
                            onPressStart={() => void queryClient.prefetchQuery(quickPicksOptions(slot.id))}
                            onPress={() => onOpen(isSlotOpen(slot) ? null : { songId: song.id, line: 'slot', slotIds: [slot.id] })}
                        />
                    );
                }

                // A part that clashes with yours offers a swap instead (agreed 2026-12-20).
                if (state === 'free' && !slot.abilities.sign_up && slot.abilities.swap_to) {
                    const isSwapOpen = open?.line === 'swap' && open.slotId === slot.id;

                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            isOpen={isSwapOpen}
                            actionLabel={`Swap to ${part} on ${song.title}`}
                            onPress={() => onOpen(isSwapOpen ? null : { songId: song.id, line: 'swap', slotId: slot.id })}
                        />
                    );
                }

                if (state === 'free') {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            shortPart={slot.part.short_name}
                            isChanged={live.isChanged(slot.id)}
                            state={state}
                            actionLabel={slot.abilities.sign_up ? `Sign up for ${part} on ${song.title}` : undefined}
                            onPress={slot.abilities.sign_up ? () => onSignUp(slot) : undefined}
                        />
                    );
                }

                if (state === 'you' && slot.abilities.take_name_off) {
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

                const problem = state === 'cant-work' ? 'Not going' : undefined;
                const isWaiting = slot.swap_asks.length > 0;
                const openSlot = () => onOpen(isSlotOpen(slot) ? null : { songId: song.id, line: 'slot', slotIds: [slot.id] });

                if (runsSet && slot.person !== null) {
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

/** A set the night has moved past, folded to one line while the jam is on. Tap to open it. */
function FoldedSet({ set, onOpen }: { set: SheetSet; onOpen: () => void }) {
    const played = set.songs.filter((song) => song.played_at !== null).length;

    return (
        <button
            type="button"
            onClick={onOpen}
            aria-label={`Show ${set.name}`}
            className="paper flex min-h-12 w-full items-center gap-2 rounded-[4px] px-4 text-left opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
        >
            <b className="font-display font-bold">{set.name}</b>
            <span className="text-[13px] text-muted">
                {set.owner.kind === 'you' ? 'You' : set.owner.name} · {played > 0 ? `${played} played` : 'skipped tonight'}
            </span>
            <span className="ml-auto text-[13px] font-semibold text-muted">Show</span>
        </button>
    );
}

/**
 * One jam's sheet: when and who's hosting, "Are you going?", and its sets. On the jam's day the Now
 * strip sits on top (a column beside the sheet on a wide screen), each set says where it is in the
 * running order, and while the jam is on, sets it has moved past fold down to a line.
 */
export type SetFilter = 'all' | 'yours' | 'open';

const isYours = (set: SheetSet) =>
    set.owner.kind === 'you' ||
    set.helpers.some((helper) => helper.kind === 'you') ||
    set.songs.some((song) => song.slots.some((slot) => slot.person?.kind === 'you'));
const hasOpenParts = (set: SheetSet) => set.is_taking_names && freePartsOf(set).free > 0;

/**
 * All sets · You're on · Open parts, as plain tabs on the desk (agreed 2026-12-22). Shown once there's
 * more than one set; Open parts only while the jam takes names.
 */
function SetFilterTabs({
    sets,
    filter,
    onChange,
    canSignUp,
}: {
    sets: SheetSet[];
    filter: SetFilter;
    onChange: (filter: SetFilter) => void;
    canSignUp: boolean;
}) {
    const tabs: { value: SetFilter; label: string; count: number }[] = [
        { value: 'all', label: 'All sets', count: sets.length },
        { value: 'yours', label: 'You’re on', count: sets.filter(isYours).length },
        ...(canSignUp ? [{ value: 'open' as const, label: 'Open parts', count: sets.filter(hasOpenParts).length }] : []),
    ];

    return (
        <div role="group" aria-label="Show" className="-mb-1 flex gap-5 px-0.5">
            {tabs.map((tab) => (
                <button
                    key={tab.value}
                    type="button"
                    aria-pressed={filter === tab.value}
                    onClick={() => onChange(tab.value)}
                    className={cn(
                        'min-h-11 border-b-2 text-sm font-semibold text-desk-ink focus-visible:outline-2 focus-visible:outline-desk-ink',
                        filter === tab.value ? 'border-desk-ink' : 'border-transparent opacity-70',
                    )}
                >
                    {tab.label} <span className="font-normal opacity-75">{tab.count}</span>
                </button>
            ))}
        </div>
    );
}

export function JamSheetView({
    jamId,
    filter: filterInAddress,
    onFilterChange,
}: {
    jamId: number;
    filter?: SetFilter;
    onFilterChange?: (filter: SetFilter) => void;
}) {
    const { data: sheet, dataUpdatedAt } = useSuspenseQuery(jamQueryOptions(jamId));
    const { offerUndo, tell } = useUndo();
    const [open, setOpen] = useState<OpenLine | null>(null);
    useKeepTappedInPlace(open);
    const [localFilter, setLocalFilter] = useState<SetFilter>('all');
    const [newSetId, setNewSetId] = useState<number | null>(null);
    // A blank set waiting for Start set; nothing is saved until then (agreed 2026-12-21).
    const [isStartingSet, setIsStartingSet] = useState(false);
    const { data: me } = useQuery(meQueryOptions());
    const [unfolded, setUnfolded] = useState<number[]>([]);
    // Sets the jam's host or an admin has tapped Edit on (see editAs.ts).
    const [editing, setEditing] = useState<number[]>([]);
    const setWrite = useSetWrite(sheet.id, tell);
    const signUp = useSignUp(sheet.id, tell);
    const takeNameOff = useTakeNameOff(sheet.id, tell);
    const setAttendance = useSetAttendance(sheet.id, tell);
    const unlessChanged = useUndoUnlessChanged(sheet.id, tell);
    const tonight = tonightBySet(sheet);
    const isLive = sheet.status === 'in_session';
    const now = sheet.tonight?.now ?? null;
    const hasScrolled = useRef(false);

    // Opened from a link to one set (e.g. My sets): go to it, unfolding it if the night has moved past
    // it. Otherwise, while the jam is on, go to the set that's on now.
    useEffect(() => {
        if (hasScrolled.current) {
            return;
        }

        const linked = /^#set-(\d+)$/.exec(window.location.hash);
        const setId = linked ? Number(linked[1]) : now?.set_id;

        if (setId === undefined) {
            return;
        }

        hasScrolled.current = true;

        const scroll = () => document.getElementById(`set-${setId}`)?.scrollIntoView?.({ block: 'start' });

        if (linked) {
            // Once it has unfolded.
            setUnfolded((sets) => (sets.includes(setId) ? sets : [...sets, setId]));
            window.requestAnimationFrame(scroll);
        } else {
            scroll();
        }
    }, [now]);

    const takeOff = (song: SheetSong, slot: SheetSlot) => {
        takeNameOff.mutate({ slotId: slot.id });
        setOpen(null);
        offerUndo({
            message: `Removed you from ${slot.part.name.toLowerCase()} on ${song.title}`,
            onUndo: unlessChanged(slot.id, null, () => signUp.mutate({ slotId: slot.id })),
        });
    };

    // From the running order, before the strip scrolls to it: unfold it if the night has moved past it.
    const goToSet = (setId: number) => setUnfolded((sets) => (sets.includes(setId) ? sets : [...sets, setId]));

    // Both copies of a song that's on twice say so, until one comes off; a finished jam is history.
    const alsoOnFor = (set: SheetSet, song: SheetSong) => {
        const others = sheet.status === 'finished' ? [] : otherSetsWith(sheet, song.song_id, set.id);

        return others.length > 0 ? `Also on ${listInWords(others.map((other) => other.set.name))}` : null;
    };

    const isFolded = (set: SheetSet) => {
        const state = tonight.get(set.id)?.state;

        return isLive && (state === 'played' || state === 'skipped') && !unfolded.includes(set.id) && set.id !== newSetId;
    };

    // Featured sets show first in the list; the running order (and "3rd up") stays as it is (agreed 2026-12-21).
    const listed = [...sheet.sets.filter((set) => set.is_featured), ...sheet.sets.filter((set) => !set.is_featured)];
    const canSignUp = sheet.is_taking_names && sheet.status !== 'finished';
    const filter: SetFilter = sheet.sets.length > 1 ? (filterInAddress ?? localFilter) : 'all';
    const changeFilter = (next: SetFilter) => (onFilterChange ? onFilterChange(next) : setLocalFilter(next));
    const shown = listed.filter((set) => filter === 'all' || (filter === 'yours' ? isYours(set) : canSignUp && hasOpenParts(set)) || set.id === newSetId);

    const sheetColumn = (
        <div className="flex flex-col gap-4">
            <ConnectionNotice updatedAt={dataUpdatedAt} />
            <JamHeader sheet={sheet}>
                {/* On the night "Are you going?" becomes "Are you here?", with who's here under it (agreed 2026-12-20). */}
                {sheet.door !== null ? (
                    <div className="flex flex-col gap-3 border-t border-rule pt-2.5">
                        <AreYouHere sheet={sheet} />
                        <WhosHere sheet={sheet} />
                    </div>
                ) : (
                    <GoingLine sheet={sheet} onChange={(status) => setAttendance.mutate(status)} />
                )}
            </JamHeader>

            {sheet.sets.length > 1 ? <SetFilterTabs sets={sheet.sets} filter={filter} onChange={changeFilter} canSignUp={canSignUp} /> : null}

            {shown.length > 1 ? (
                <nav aria-label="Sets" className="-mx-1 flex gap-2 overflow-x-auto px-1 text-sm font-semibold">
                    {shown.map((set) => {
                        const count = setCountText(set, sheet.is_taking_names && sheet.status !== 'finished');

                        return (
                            <a
                                key={set.id}
                                href={`#set-${set.id}`}
                                aria-label={count ? `${set.name}, ${count}` : undefined}
                                className="flex min-h-11 shrink-0 flex-col justify-center border-b-[1.5px] border-desk-action/70 px-0.5 leading-tight focus-visible:outline-2 focus-visible:outline-desk-ink"
                            >
                                {set.name}
                                {count ? <span className="text-xs font-normal text-desk-muted">{count}</span> : null}
                            </a>
                        );
                    })}
                </nav>
            ) : null}

            {sheet.sets.length === 0 ? (
                <p className="text-sm text-desk-muted">{sheet.status === 'finished' ? 'Nothing was written on this sheet.' : 'No sets on this sheet yet.'}</p>
            ) : null}

            {filter !== 'all' && shown.length === 0 ? (
                <p className="text-sm text-desk-muted">{filter === 'yours' ? 'You’re not on any sets yet.' : 'No open parts. Every part has someone on it.'}</p>
            ) : null}

            {shown.map((actual) => {
                const isEditing = editing.includes(actual.id);
                const set = asShown(actual, isEditing);

                return (
                    <div key={set.id} id={`set-${set.id}`} className={sheet.tonight ? 'scroll-mt-20 lg:scroll-mt-4' : 'scroll-mt-4'}>
                        {isFolded(set) ? (
                            <Arrives key="folded">
                                <FoldedSet set={set} onOpen={() => setUnfolded([...unfolded, set.id])} />
                            </Arrives>
                        ) : (
                            <Arrives key="open">
                                <SetOnSheet
                                    jamId={sheet.id}
                                    set={set}
                                    isJamTakingNames={sheet.is_taking_names && sheet.status !== 'finished'}
                                    tonight={tonight.get(set.id)}
                                    isEditing={isEditing}
                                    onEditingChange={(isNowEditing) =>
                                        setEditing(isNowEditing ? [...editing, set.id] : editing.filter((setId) => setId !== set.id))
                                    }
                                >
                                    {set.songs.map((song) => (
                                        <SongOnSheet
                                            key={song.id}
                                            jamId={sheet.id}
                                            set={set}
                                            song={song}
                                            open={open?.songId === song.id ? open : null}
                                            onOpen={setOpen}
                                            onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                                            onTakeOff={(slot) => takeOff(song, slot)}
                                            isNow={now?.set_song_id === song.id}
                                            isLive={isLive}
                                            alsoOn={alsoOnFor(set, song)}
                                        />
                                    ))}
                                </SetOnSheet>
                            </Arrives>
                        )}
                    </div>
                );
            })}

            {sheet.abilities.start_set && sheet.status !== 'finished' ? (
                isStartingSet ? (
                    <NewSetCard
                        suggestedName={me ? `${me.name}'s set` : 'Your set'}
                        actionLabel="Start set"
                        isSaving={setWrite.isPending}
                        onCancel={() => setIsStartingSet(false)}
                        onSave={(name) =>
                            void setWrite
                                .mutateAsync({ kind: 'start', name })
                                .then((set) => {
                                    setIsStartingSet(false);

                                    if (set) {
                                        setNewSetId(set.id);
                                        offerUndo({ message: `Started ${set.name}`, onUndo: () => setWrite.mutate({ kind: 'rub-out-set', setId: set.id }) });
                                    }
                                })
                                .catch(() => null)
                        }
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsStartingSet(true)}
                        className="min-h-14 rounded-[4px] border-[1.5px] border-dashed border-desk-action/70 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                    >
                        + Start a new set
                    </button>
                )
            ) : null}

            <FinishJam sheet={sheet} />
        </div>
    );

    return (
        <LiveSheetProvider jamId={sheet.id} me={me ? { id: me.id, name: me.name } : undefined}>
            <SettledAfterFirstShow>
                {sheet.tonight === null ? (
                    sheetColumn
                ) : (
                    <SheetWithNowStrip sheet={sheet} onGoToSet={goToSet}>
                        {sheetColumn}
                    </SheetWithNowStrip>
                )}
            </SettledAfterFirstShow>
        </LiveSheetProvider>
    );
}

/** Under a set's name in the row of sets: how many parts are free, or that it's closed. */
function setCountText(set: SheetSet, isJamTakingNames: boolean): string | null {
    if (!isJamTakingNames) {
        return null;
    }

    if (!set.is_taking_names) {
        return 'closed';
    }

    const { free, total } = freePartsOf(set);

    return total === 0 ? null : free === 0 ? 'full' : `${free} free`;
}
