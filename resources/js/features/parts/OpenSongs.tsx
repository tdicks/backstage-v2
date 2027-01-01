import { useState } from 'react';
import { Slot } from '@/components/Slot';
import { InterestToggle, interestWords, type InterestSlot } from '@/features/sheet/interest';
import { TakePartLine } from '@/features/sheet/WhoPlaysLines';
import type { SheetSlot } from '@/features/sheet/queries';
import { WhatsThis } from '@/components/WhatsThis';
import { useUndo } from '@/components/UndoToast';
import { useHomeWrite } from '@/features/home/queries';
import { messageOf } from '@/features/sheet/queries';
import type { OpenSet, OpenSlot, OpenSong } from './queries';

/**
 * Free-part notes in a list (Parts you could play, Home; agreed 2026-12-28): two taps, as on the
 * sheet (user decision 2027-01-01). Tapping a note opens the sheet's tray under its song, "Drums on
 * Valerie is free" with I'm interested · Take it; tapping it again closes it, and one tray is open
 * at a time. Taking it turns the note to your "✓ You" where it is, with Undo, and nothing moves or
 * goes until the place is opened again. `taken` maps the slots you took here to their version now,
 * for Undo; `interestedHere` the interest you changed here.
 */
export function useSignUpInPlace() {
    const [taken, setTaken] = useState<Record<number, number>>({});
    const [openSlotId, setOpenSlotId] = useState<number | null>(null);
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();

    const signUp = (set: OpenSet, song: OpenSong, slot: OpenSlot) => {
        const jamId = set.jam?.id ?? null;

        write.mutate(
            { kind: 'sign-up', slotId: slot.slot_id, version: slot.version, jamId },
            {
                onSuccess: (updated) => {
                    setTaken((was) => ({ ...was, [slot.slot_id]: updated.version }));
                    offerUndo({
                        message: `You're on ${slot.part.toLowerCase()} for ${song.title}`,
                        onUndo: () =>
                            write.mutate(
                                { kind: 'take-off', slotId: slot.slot_id, version: updated.version, jamId },
                                {
                                    onSuccess: (back) => {
                                        slot.version = back.version;
                                        setTaken(({ [slot.slot_id]: _gone, ...rest }) => rest);
                                    },
                                },
                            ),
                    });
                },
                onError: (error) => tell(messageOf(error, "Couldn't put your name down. Try again.")),
            },
        );
    };

    const { interestedHere, setInterest } = useInterestHere();

    return {
        taken,
        signUp,
        isBusy: write.isPending,
        interestedHere,
        setInterest: (set: OpenSet, song: OpenSong, slot: OpenSlot, isInterested: boolean) => setInterest(set.jam?.id ?? null, song.title, slot, isInterested),
        openSlotId,
        setOpenSlotId,
    };
}

export type PartList = ReturnType<typeof useSignUpInPlace>;

/** A part in a list, as interest needs it. */
type ListedPart = { slot_id: number; part: string; interested: SheetSlot['interested']; show_interest: boolean };

/**
 * Saying you're interested from a list (Home, Parts you could play, the Sets cards), through Home's
 * writes, with Undo. `interestedHere` holds what you changed here until the list loads again.
 */
export function useInterestHere() {
    const [interestedHere, setInterestedHere] = useState<Record<number, boolean>>({});
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();

    const setInterest = (jamId: number | null, songTitle: string, slot: ListedPart, isInterested: boolean, withUndo = true) => {
        const part = slot.part.toLowerCase();
        setInterestedHere((was) => ({ ...was, [slot.slot_id]: isInterested }));
        write.mutate(
            { kind: isInterested ? 'interest' : 'not-interested', slotId: slot.slot_id, jamId },
            {
                onSuccess: () =>
                    withUndo
                        ? offerUndo({
                              message: isInterested ? `You’re interested in ${part} on ${songTitle}` : `Not interested in ${part} on ${songTitle} now`,
                              onUndo: () => setInterest(jamId, songTitle, slot, !isInterested, false),
                          })
                        : undefined,
                onError: (error) => {
                    setInterestedHere(({ [slot.slot_id]: _gone, ...rest }) => rest);
                    tell(messageOf(error, "Couldn't send that. Try again."));
                },
            },
        );
    };

    return { interestedHere, setInterest };
}

/** A stand-in for you in a part's interested list, for interest changed here before the list reloads. */
const you = { id: 0, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;

/** The part as interest sees it, with what you changed here. */
export function asInterestSlot(slot: ListedPart, interestedHere: Record<number, boolean>): InterestSlot {
    const others = slot.interested.filter((person) => person.kind !== 'you');
    const isYours = interestedHere[slot.slot_id] ?? slot.interested.some((person) => person.kind === 'you');

    return { id: slot.slot_id, part: { name: slot.part }, interested: isYours ? [you, ...others] : others, abilities: { show_interest: slot.show_interest } };
}

/**
 * A song's title and artist. When it was suggested for you, a purple ? by the title says why in a
 * bubble (user decision 2026-12-31; it said why under the artist all the time before). Only on
 * Home for now.
 */
function SongWords({ song }: { song: OpenSong }) {
    return (
        <span className="min-w-[7rem] flex-1">
            <span className="flex items-center gap-1">
                <b className="min-w-0 font-semibold">{song.title}</b>
                {song.reason ? <WhatsThis label={`Why ${song.title} is suggested`}>{song.reason}</WhatsThis> : null}
            </span>
            <span className="block text-detail text-muted">{song.artist}</span>
        </span>
    );
}

/** Free-part notes side by side under or beside a song; more go on the next row. */
const NOTES_TO_A_ROW = 3;

/** A set's songs with an open part: title, artist and why it suits you, then the sheet's free-part notes. */
export function OpenSongs({ set, songs = set.songs, list, className }: { set: OpenSet; songs?: OpenSong[]; list: PartList; className?: string }) {
    const { taken, signUp, isBusy, interestedHere, setInterest, openSlotId, setOpenSlotId } = list;

    return (
        <ul aria-label={`Songs in ${set.name}`} className={className}>
            {songs.map((song) => (
                // At most three notes to a row, the rest on the next (user decision 2026-12-31); when
                // they don't fit beside the song's words, they go under them, so the words never
                // squeeze to a word a line.
                <li key={song.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-rule py-2">
                    <SongWords song={song} />
                    <span
                        className="ml-auto grid flex-none gap-1.5 [--note:5.25rem] sm:[--note:6rem]"
                        style={{ gridTemplateColumns: `repeat(${Math.min(song.open.length, NOTES_TO_A_ROW)}, var(--note))` }}
                    >
                        {song.open.map((slot) => {
                            if (slot.slot_id in taken) {
                                return <Slot key={slot.slot_id} part={slot.part} shortPart={slot.short_part} state="you" />;
                            }

                            const { interest, isYourInterest } = interestWords(asInterestSlot(slot, interestedHere));

                            return (
                                <Slot
                                    key={slot.slot_id}
                                    part={slot.part}
                                    shortPart={slot.short_part}
                                    state="free"
                                    interest={interest}
                                    isYourInterest={isYourInterest}
                                    isOpen={openSlotId === slot.slot_id}
                                    actionLabel={`Sign up for ${slot.part.toLowerCase()} on ${song.title}`}
                                    onPress={isBusy ? undefined : () => setOpenSlotId(openSlotId === slot.slot_id ? null : slot.slot_id)}
                                />
                            );
                        })}
                    </span>
                    {song.open.map((slot) => {
                        if (openSlotId !== slot.slot_id || slot.slot_id in taken) {
                            return null;
                        }

                        const interestSlot = asInterestSlot(slot, interestedHere);
                        const close = () => setOpenSlotId(null);

                        return (
                            <TakePartLine
                                key={slot.slot_id}
                                part={slot.part}
                                songTitle={song.title}
                                onTake={() => signUp(set, song, slot)}
                                onClose={close}
                                className="basis-full"
                                interest={{
                                    slot: interestSlot,
                                    isOnJam: set.jam !== null,
                                    button: (
                                        <InterestToggle
                                            slot={interestSlot}
                                            songTitle={song.title}
                                            onShow={() => {
                                                setInterest(set, song, slot, true);
                                                close();
                                            }}
                                            onDrop={() => {
                                                setInterest(set, song, slot, false);
                                                close();
                                            }}
                                        />
                                    ),
                                }}
                            />
                        );
                    })}
                </li>
            ))}
        </ul>
    );
}
