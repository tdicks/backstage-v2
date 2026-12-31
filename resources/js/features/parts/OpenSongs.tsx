import { useState } from 'react';
import { Slot } from '@/components/Slot';
import { WhatsThis } from '@/components/WhatsThis';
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
                // At most three notes to a row, the rest on the next (user decision 2026-12-31); when
                // they don't fit beside the song's words, they go under them, so the words never
                // squeeze to a word a line.
                <li key={song.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-rule py-2">
                    <SongWords song={song} />
                    <span
                        className="ml-auto grid flex-none gap-1.5 [--note:5.25rem] sm:[--note:6rem]"
                        style={{ gridTemplateColumns: `repeat(${Math.min(song.open.length, NOTES_TO_A_ROW)}, var(--note))` }}
                    >
                        {song.open.map((slot) =>
                            slot.slot_id in taken ? (
                                <Slot key={slot.slot_id} part={slot.part} shortPart={slot.short_part} state="you" />
                            ) : (
                                <Slot
                                    key={slot.slot_id}
                                    part={slot.part}
                                    shortPart={slot.short_part}
                                    state="free"
                                    actionLabel={`Sign up for ${slot.part.toLowerCase()} on ${song.title}`}
                                    onPress={isBusy ? undefined : () => onSignUp(set, song, slot)}
                                />
                            ),
                        )}
                    </span>
                </li>
            ))}
        </ul>
    );
}
