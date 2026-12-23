import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { getEcho, useConnection } from '@/lib/realtime/echo';
import { sheetKeys, type JamSheet, type SheetSlot } from './queries';

/**
 * Live updates on a jam's sheet (agreed 2026-12-21, no locks):
 * - someone else's change fetches the sheet again, and the notes it changed get a brief tint;
 * - you see who else is editing a set ("Jo is editing");
 * - a set you have open that someone deletes closes with a toast saying who;
 * - typing in a box someone else just saved asks whose words to keep (see useSharedText).
 * Your own changes, from any phone or tab, never get a marker.
 */

type Person = { id: number; name: string };
type SheetChanged = { jam_id?: number; set_id?: number; by: Person };
type Editing = Person & { setIds: number[] };

type LiveSheet = {
    /** Notes someone else just changed, tinted for a couple of seconds. */
    isChanged: (slotId: number) => boolean;
    /** Who else has this set open to edit. */
    editorsOf: (setId: number) => string[];
    /** Say whether you have this set open to edit. */
    reportEditing: (setId: number, isEditing: boolean) => void;
    /** Who made the last change that came in, for "Jo just changed this". */
    lastChangedBy: () => string | null;
};

const quiet: LiveSheet = {
    isChanged: () => false,
    editorsOf: () => [],
    reportEditing: () => {},
    lastChangedBy: () => null,
};

const LiveSheetContext = createContext<LiveSheet>(quiet);

export function useLiveSheet(): LiveSheet {
    return useContext(LiveSheetContext);
}

/** How long a changed note stays tinted. */
export const TINT_MS = 2_000;

/** Which notes someone else changed: a different name on it, or a note that's new. */
export function changedSlots(before: JamSheet | undefined, after: JamSheet | undefined): number[] {
    if (!before || !after) {
        return [];
    }

    const was = new Map<number, number | null>();
    before.sets.forEach((set) => set.songs.forEach((song) => song.slots.forEach((slot) => was.set(slot.id, slot.person?.id ?? null))));

    const changed: number[] = [];
    after.sets.forEach((set) =>
        set.songs.forEach((song) =>
            song.slots.forEach((slot) => {
                if (!was.has(slot.id) || was.get(slot.id) !== (slot.person?.id ?? null)) {
                    changed.push(slot.id);
                }
            }),
        ),
    );

    return changed;
}

/** A jam's sheet listens on its jam's channel; a planned set's page (a negative id) on the set's own. */
export function channelOf(jamId: number): string {
    return jamId < 0 ? `set.${-jamId}` : `jam.${jamId}`;
}

export function LiveSheetProvider({ jamId, me, children }: { jamId: number; me: Person | undefined; children: ReactNode }) {
    const meId = me?.id;
    const queryClient = useQueryClient();
    const { tell } = useUndo();
    const connection = useConnection();
    const [changed, setChanged] = useState<number[]>([]);
    const [others, setOthers] = useState<Editing[]>([]);
    const mine = useRef(new Set<number>());
    const lastBy = useRef<string | null>(null);
    const whisperRef = useRef<() => void>(() => {});
    const wasConnected = useRef(false);

    useEffect(() => {
        const echo = getEcho();

        if (echo === null) {
            return;
        }

        const channelName = channelOf(jamId);
        const channel = echo.join(channelName);
        const sendMine = () => {
            if (me !== undefined) {
                channel.whisper('editing', { id: me.id, name: me.name, setIds: [...mine.current] } satisfies Editing);
            }
        };
        whisperRef.current = sendMine;

        channel
            .here(() => sendMine())
            .joining(() => sendMine())
            .leaving((member: Person) => setOthers((editing) => editing.filter((other) => other.id !== member.id)))
            .listenForWhisper('editing', (whisper: Editing) => {
                setOthers((editing) => [...editing.filter((other) => other.id !== whisper.id), ...(whisper.setIds.length > 0 ? [whisper] : [])]);
            })
            .listen('.sheet.changed', (event: SheetChanged) => {
                const before = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));
                const isYours = event.by.id === meId;
                lastBy.current = isYours ? null : event.by.name;

                void queryClient.refetchQueries({ queryKey: sheetKeys.jam(jamId) }).then(() => {
                    const after = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));

                    if (isYours || !before || !after) {
                        return;
                    }

                    const gone = before.sets.filter((set) => mine.current.has(set.id) && !after.sets.some((other) => other.id === set.id));
                    gone.forEach((set) => {
                        mine.current.delete(set.id);
                        tell(`${event.by.name} deleted ${set.name}`);
                    });

                    const slots = changedSlots(before, after);

                    if (slots.length > 0) {
                        setChanged((current) => [...current, ...slots]);
                        window.setTimeout(() => setChanged((current) => current.filter((id) => !slots.includes(id))), TINT_MS);
                    }
                });
            });

        return () => {
            whisperRef.current = () => {};
            echo.leave(channelName);
            setOthers([]);
        };
    }, [jamId, me, meId, queryClient, tell]);

    // Back after losing the connection: catch up on whatever was missed.
    useEffect(() => {
        if (connection === 'connected') {
            if (wasConnected.current) {
                void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) });
            }

            wasConnected.current = true;
        }
    }, [connection, jamId, queryClient]);

    const reportEditing = useCallback((setId: number, isEditing: boolean) => {
        if (mine.current.has(setId) === isEditing) {
            return;
        }

        if (isEditing) {
            mine.current.add(setId);
        } else {
            mine.current.delete(setId);
        }

        whisperRef.current();
    }, []);

    const value = useMemo<LiveSheet>(
        () => ({
            isChanged: (slotId) => changed.includes(slotId),
            editorsOf: (setId) => others.filter((other) => other.id !== meId && other.setIds.includes(setId)).map((other) => other.name),
            reportEditing,
            lastChangedBy: () => lastBy.current,
        }),
        [changed, others, meId, reportEditing],
    );

    return <LiveSheetContext.Provider value={value}>{children}</LiveSheetContext.Provider>;
}

/**
 * A text box others might save at the same time (a set's description, a song's note). What's
 * typed is never overwritten: if someone else saves the box while you're typing in it, `theirs`
 * holds their words until you choose, and leaving the box doesn't save until then.
 */
export function useSharedText(saved: string, save: (text: string) => void) {
    const { lastChangedBy } = useLiveSheet();
    const [text, setText] = useState(saved);
    const [theirs, setTheirs] = useState<{ text: string; by: string } | null>(null);
    const base = useRef(saved);
    const isTyping = useRef(false);
    const textRef = useRef(text);
    textRef.current = text;

    useEffect(() => {
        if (saved === base.current) {
            return;
        }

        const typed = textRef.current;

        if (isTyping.current && typed !== base.current && typed !== saved) {
            setTheirs({ text: saved, by: lastChangedBy() ?? 'Someone' });
        } else {
            setText(saved);
        }

        base.current = saved;
    }, [saved, lastChangedBy]);

    return {
        text,
        setText,
        theirs,
        onFocus: () => {
            isTyping.current = true;
        },
        onBlur: () => {
            isTyping.current = false;

            if (theirs === null) {
                save(text);
            }
        },
        keepYours: () => {
            setTheirs(null);
            save(text);
        },
        takeTheirs: () => {
            if (theirs) {
                setText(theirs.text);
            }

            setTheirs(null);
        },
    };
}

/** “Jo just changed this to …”, with Keep yours and Use Jo’s. */
export function TheirWords({ theirs, onKeep, onUse }: { theirs: { text: string; by: string }; onKeep: () => void; onUse: () => void }) {
    return (
        <div role="status" className="mt-1 text-body">
            <p className="text-muted">
                {theirs.by} just changed this {theirs.text === '' ? 'to nothing' : <>to “{theirs.text}”</>}.
            </p>
            <div className="flex gap-4">
                <button type="button" onClick={onKeep} className="min-h-9 font-semibold text-ink underline-offset-2 hover:underline">
                    Keep yours
                </button>
                <button type="button" onClick={onUse} className="min-h-9 font-semibold text-action-ink underline-offset-2 hover:underline">
                    {theirs.by === 'Someone' ? 'Use theirs' : `Use ${theirs.by}’s`}
                </button>
            </div>
        </div>
    );
}

/**
 * A free note's line is open (e.g. "Who's playing drums?" with Me) and someone else takes the part:
 * `onTaken` gets their name ("Sam took drums on Valerie"). Only changes
 * someone else made count (`isChangedByOthers`), so your own picks never trigger it.
 */
export function useTakenWhileOpen(slot: SheetSlot | undefined, isChangedByOthers: boolean, onTaken: (name: string) => void) {
    const wasFree = useRef<number | null>(null);
    const onTakenRef = useRef(onTaken);
    onTakenRef.current = onTaken;
    const slotId = slot?.id;
    const isFree = slot !== undefined && slot.person === null && slot.asks.length === 0;
    const takenBy = slot?.person && slot.person.kind !== 'you' ? slot.person.name : null;

    useEffect(() => {
        if (slotId === undefined) {
            wasFree.current = null;
        } else if (isFree) {
            wasFree.current = slotId;
        } else if (wasFree.current === slotId && isChangedByOthers && takenBy !== null) {
            wasFree.current = null;
            onTakenRef.current(takenBy);
        }
    }, [slotId, isFree, isChangedByOthers, takenBy]);
}
