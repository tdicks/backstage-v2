import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { SetCard } from '@/components/SetCard';
import { SetSongRow } from '@/components/SetSongRow';
import { Slot, type SlotState } from '@/components/Slot';
import { useUndo } from '@/components/UndoToast';
import { LeavePartLine, TakePartLine } from './WhoPlaysLines';

type ExampleSlot = {
    id: string;
    part: string;
    /** 'you', someone's name, or null when free. */
    holder: string | null;
    problem?: string;
    isNew?: boolean;
    /** The owner asked this person, who hasn't answered yet. */
    asked?: string;
    /** You've been asked, by this person. */
    askedYouBy?: string;
};

type ExampleSong = {
    id: string;
    title: string;
    artist: string;
    slots: ExampleSlot[];
};

type ExampleSet = {
    id: string;
    title: string;
    organiser: string;
    isYours?: boolean;
    isTakingNames: boolean;
    songs: ExampleSong[];
};

const EXAMPLE_SETS: ExampleSet[] = [
    {
        id: 'early',
        title: 'Early doors',
        organiser: 'Priya',
        isTakingNames: true,
        songs: [
            {
                id: 'valerie',
                title: 'Valerie',
                artist: 'Amy Winehouse',
                slots: [
                    { id: 'valerie-vox', part: 'Vocals', holder: 'Priya' },
                    {
                        id: 'valerie-bvox',
                        part: 'Backing vocals',
                        holder: 'you',
                    },
                    { id: 'valerie-gtr', part: 'Guitar', holder: null },
                    { id: 'valerie-keys', part: 'Keys', holder: null },
                    { id: 'valerie-bass', part: 'Bass', holder: 'you' },
                    {
                        id: 'valerie-drums',
                        part: 'Drums',
                        holder: null,
                        isNew: true,
                    },
                ],
            },
            {
                id: 'superstition',
                title: 'Superstition',
                artist: 'Stevie Wonder',
                slots: [
                    { id: 'sup-vox', part: 'Vocals', holder: 'Jo' },
                    { id: 'sup-keys', part: 'Keys', holder: 'Jo' },
                    {
                        id: 'sup-bass',
                        part: 'Bass',
                        holder: null,
                        askedYouBy: 'Priya',
                    },
                    {
                        id: 'sup-drums',
                        part: 'Drums',
                        holder: 'Lee',
                        problem: 'Not going',
                    },
                ],
            },
        ],
    },
    {
        id: 'heavy',
        title: 'Heavy hour',
        organiser: 'You',
        isYours: true,
        isTakingNames: true,
        songs: [
            {
                id: 'sandman',
                title: 'Enter Sandman',
                artist: 'Metallica',
                slots: [
                    {
                        id: 'sand-vox',
                        part: 'Vocals',
                        holder: null,
                        asked: 'Jo',
                    },
                    { id: 'sand-gtr', part: 'Guitar', holder: 'you' },
                    { id: 'sand-bass', part: 'Bass', holder: null },
                    { id: 'sand-drums', part: 'Drums', holder: 'Marco' },
                ],
            },
        ],
    },
    {
        id: 'closing',
        title: 'Closing set',
        organiser: 'Sam',
        isTakingNames: false,
        songs: [
            {
                id: 'brightside',
                title: 'Mr Brightside',
                artist: 'The Killers',
                slots: [
                    { id: 'bright-vox', part: 'Vocals', holder: 'Sam' },
                    { id: 'bright-gtr', part: 'Guitar', holder: null },
                    { id: 'bright-bass', part: 'Bass', holder: 'Dan' },
                    { id: 'bright-drums', part: 'Drums', holder: null },
                ],
            },
        ],
    },
];

function slotState(slot: ExampleSlot, isTakingNames: boolean): SlotState {
    if (slot.askedYouBy && slot.holder === null) {
        return 'asked-you';
    }

    if (slot.asked && slot.holder === null) {
        return 'asked';
    }

    if (slot.holder === 'you') {
        return 'you';
    }

    if (slot.holder !== null) {
        return slot.problem ? 'cant-work' : 'someone';
    }

    if (!isTakingNames) {
        return 'not-taking-names';
    }

    return 'free';
}

/** How long a pretend save takes, so the connection marker has something to show. */
const PRETEND_SAVE_MS = 1200;

/**
 * A pretend sheet for trying the building blocks before the real sheet arrives.
 * Changes live only in this page; nothing reaches the server.
 */
export function ExampleSheet({ saveDelayMs = PRETEND_SAVE_MS }: { saveDelayMs?: number }) {
    const [holders, setHolders] = useState<Record<string, string | null>>({});
    const [answered, setAnswered] = useState<Record<string, true>>({});
    /** The free part whose "Take it" line is open, as on the real sheet (user decision 2027-01-01). */
    const [taking, setTaking] = useState<string | null>(null);
    /** Your part whose "Take my name off" line is open. */
    const [leaving, setLeaving] = useState<string | null>(null);
    const { offerUndo } = useUndo();
    const pretendSave = useMutation({
        mutationKey: ['example-sheet'],
        mutationFn: () => new Promise<void>((resolve) => window.setTimeout(resolve, saveDelayMs)),
    });

    const setHolder = (slotIds: string[], holder: string | null) => {
        setHolders((current) => ({
            ...current,
            ...Object.fromEntries(slotIds.map((slotId) => [slotId, holder])),
        }));
        pretendSave.mutate();
    };

    const takeYourNameOff = (song: ExampleSong, slot: ExampleSlot) => {
        setHolder([slot.id], null);
        offerUndo({
            message: `Removed you from ${slot.part.toLowerCase()} on ${song.title}`,
            onUndo: () => setHolder([slot.id], 'you'),
        });
    };

    return (
        <div className="flex flex-col gap-4">
            <p className="rounded-lg border border-dashed border-hint bg-hint-soft px-3 py-2 text-body text-hint-ink">
                Example sheet. Priya has asked you to play bass on Superstition. Tap a free part to take it, or your name to take it off. Nothing here is saved.
            </p>
            {EXAMPLE_SETS.map((set) => (
                <SetCard key={set.id} title={set.title} organiser={set.organiser} isYours={set.isYours} isTakingNames={set.isTakingNames}>
                    {set.songs.map((song) => {
                        const slots = song.slots.map((original) => ({
                            ...original,
                            holder: original.id in holders ? (holders[original.id] ?? null) : original.holder,
                            askedYouBy: answered[original.id] ? undefined : original.askedYouBy,
                        }));
                        const takingSlot = slots.find((slot) => slot.id === taking && slotState(slot, set.isTakingNames) === 'free');
                        const leavingSlot = slots.find((slot) => slot.id === leaving && slotState(slot, set.isTakingNames) === 'you');

                        return (
                            <SetSongRow
                                key={song.id}
                                title={song.title}
                                artist={song.artist}
                                below={
                                    takingSlot ? (
                                        <TakePartLine
                                            part={takingSlot.part}
                                            songTitle={song.title}
                                            onTake={() => setHolder([takingSlot.id], 'you')}
                                            onClose={() => setTaking(null)}
                                        />
                                    ) : leavingSlot ? (
                                        <LeavePartLine
                                            part={leavingSlot.part}
                                            songTitle={song.title}
                                            onLeave={() => takeYourNameOff(song, leavingSlot)}
                                            onClose={() => setLeaving(null)}
                                        />
                                    ) : undefined
                                }
                            >
                                {slots.map((slot) => {
                                    const state = slotState(slot, set.isTakingNames);
                                    const part = slot.part.toLowerCase();

                                    if (state === 'asked-you') {
                                        return (
                                            <Slot
                                                key={slot.id}
                                                part={slot.part}
                                                state={state}
                                                name={slot.askedYouBy}
                                                onAnswer={(answer) => {
                                                    setAnswered((current) => ({
                                                        ...current,
                                                        [slot.id]: true,
                                                    }));
                                                    setHolder([slot.id], answer === 'in' ? 'you' : null);
                                                }}
                                            />
                                        );
                                    }

                                    if (state === 'asked') {
                                        return <Slot key={slot.id} part={slot.part} state={state} name={slot.asked} />;
                                    }

                                    if (state === 'free') {
                                        return (
                                            <Slot
                                                key={slot.id}
                                                part={slot.part}
                                                state={state}
                                                isNew={slot.isNew}
                                                isOpen={taking === slot.id}
                                                actionLabel={`Sign up for ${part} on ${song.title}`}
                                                onPress={() => {
                                                    setLeaving(null);
                                                    setTaking(taking === slot.id ? null : slot.id);
                                                }}
                                            />
                                        );
                                    }

                                    if (state === 'you') {
                                        return (
                                            <Slot
                                                key={slot.id}
                                                part={slot.part}
                                                state={state}
                                                isNew={slot.isNew}
                                                isOpen={leaving === slot.id}
                                                actionLabel={`Take your name off ${part} on ${song.title}`}
                                                onPress={() => {
                                                    setTaking(null);
                                                    setLeaving(leaving === slot.id ? null : slot.id);
                                                }}
                                            />
                                        );
                                    }

                                    return (
                                        <Slot
                                            key={slot.id}
                                            part={slot.part}
                                            state={state}
                                            name={slot.holder ?? undefined}
                                            problem={slot.problem}
                                            isNew={slot.isNew}
                                        />
                                    );
                                })}
                            </SetSongRow>
                        );
                    })}
                </SetCard>
            ))}
        </div>
    );
}
