import { useState } from 'react';
import { Slot } from '@/components/Slot';
import { useUndo } from '@/components/UndoToast';
import { useHomeWrite } from '@/features/home/queries';
import { messageOf } from '@/features/sheet/queries';
import type { OpenSet, OpenSlot, OpenSong } from './queries';

/**
 * Signing up from a free-part note on Parts you could play and on Home (agreed 2026-12-28): the
 * note turns to your "✓ You" where it is, with Undo, and nothing moves or goes until the place is
 * opened again. `taken` maps the slots you took here to their version now, for Undo.
 */
export function useSignUpInPlace() {
    const [taken, setTaken] = useState<Record<number, number>>({});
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

    return { taken, signUp, isBusy: write.isPending };
}

/** A set's songs with an open part: title, artist and why it suits you, then the sheet's free-part notes. */
export function OpenSongs({
    set,
    songs = set.songs,
    taken,
    onSignUp,
    isBusy,
    className,
}: {
    set: OpenSet;
    songs?: OpenSong[];
    taken: Record<number, number>;
    onSignUp: (set: OpenSet, song: OpenSong, slot: OpenSlot) => void;
    isBusy: boolean;
    className?: string;
}) {
    return (
        <ul aria-label={`Songs in ${set.name}`} className={className}>
            {songs.map((song) => (
                <li key={song.id} className="flex items-center justify-between gap-3 border-t border-rule py-2">
                    <span className="min-w-0">
                        <b className="block font-semibold">{song.title}</b>
                        <span className="block text-detail text-muted">{song.artist}</span>
                        {/* Why it suits you, in hint purple (agreed 2026-12-30); only on Home for now. */}
                        {song.reason ? <span className="block text-detail text-hint-ink">{song.reason}</span> : null}
                    </span>
                    <span className="flex flex-none gap-1.5">
                        {song.open.map((slot) =>
                            slot.slot_id in taken ? (
                                <Slot key={slot.slot_id} part={slot.part} shortPart={slot.short_part} state="you" className="min-w-[4.5rem]" />
                            ) : (
                                <Slot
                                    key={slot.slot_id}
                                    part={slot.part}
                                    shortPart={slot.short_part}
                                    state="free"
                                    actionLabel={`Sign up for ${slot.part.toLowerCase()} on ${song.title}`}
                                    onPress={isBusy ? undefined : () => onSignUp(set, song, slot)}
                                    className="min-w-[4.5rem]"
                                />
                            ),
                        )}
                    </span>
                </li>
            ))}
        </ul>
    );
}
