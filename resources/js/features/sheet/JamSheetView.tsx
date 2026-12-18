import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { InlinePicker } from '@/components/InlinePicker';
import { SetCard } from '@/components/SetCard';
import { SetSongRow } from '@/components/SetSongRow';
import { Slot, type SlotState } from '@/components/Slot';
import { StatusBadge, type Status } from '@/components/StatusBadge';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import { groupByHolder } from './groupByHolder';
import {
    jamQueryOptions,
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
    if (slot.person === null) {
        return slot.abilities.sign_up || set.is_taking_names ? 'free' : 'not-taking-names';
    }

    if (slot.person.kind === 'you') {
        return 'you';
    }

    return slot.person.attendance === 'not_coming' ? 'cant-work' : 'someone';
}

function jamStatus(sheet: JamSheet): { status: Status; label?: string } {
    if (sheet.status === 'in_session') {
        return { status: 'on-now', label: 'In session' };
    }

    if (sheet.status === 'finished') {
        return { status: 'finished' };
    }

    return { status: sheet.is_taking_names ? 'taking-names' : 'not-taking-names' };
}

function AttendanceChoice({ value, onChange }: { value: JamSheet['your_attendance']; onChange: (status: Attendance) => void }) {
    const options: { status: Attendance; label: string }[] = [
        { status: 'coming', label: 'Coming' },
        { status: 'not_coming', label: 'Not coming' },
    ];

    return (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Are you coming?">
            <span className="text-sm">Are you coming?</span>
            <div className="inline-flex overflow-hidden rounded-[4px] border border-line bg-surface">
                {options.map((option) => (
                    <button
                        key={option.status}
                        type="button"
                        aria-pressed={value === option.status}
                        onClick={() => onChange(option.status)}
                        className={cn(
                            'min-h-11 px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink',
                            value === option.status ? 'bg-you-soft text-you-ink' : 'text-ink',
                        )}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

type SongProps = {
    set: SheetSet;
    song: SheetSong;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onSignUp: (slot: SheetSlot) => void;
    onTakeOff: (slots: SheetSlot[], isAll: boolean) => void;
};

function SongOnSheet({ set, song, isOpen, onOpenChange, onSignUp, onTakeOff }: SongProps) {
    const yourSlots = song.slots.filter((slot) => slot.person?.kind === 'you' && slot.abilities.take_name_off);
    const groups = groupByHolder(song.slots, (slot) => {
        const state = slotState(slot, set);

        if (state === 'you') {
            return 'you';
        }

        return state === 'someone' || state === 'cant-work' ? `person-${slot.person?.id}` : null;
    });
    const showPicker = isOpen && yourSlots.length > 1;

    return (
        <SetSongRow
            title={song.title}
            artist={song.artist}
            below={
                showPicker ? (
                    <InlinePicker
                        prompt="Take your name off"
                        onClose={() => onOpenChange(false)}
                        options={yourSlots.map((slot) => ({ id: String(slot.id), label: slot.part.name }))}
                        emptyLabel="Pick a part"
                        confirmLabel={(picked) =>
                            picked.length === yourSlots.length
                                ? 'Take off all your parts'
                                : `Take off ${listInWords(picked.map((option) => option.label.toLowerCase()))}`
                        }
                        onConfirm={(pickedIds) =>
                            onTakeOff(
                                yourSlots.filter((slot) => pickedIds.includes(String(slot.id))),
                                pickedIds.length === yourSlots.length,
                            )
                        }
                    />
                ) : null
            }
        >
            {groups.map((group) => {
                const [slot] = group;

                if (slot === undefined) {
                    return null;
                }

                const state = slotState(slot, set);
                const partNames = group.map((member) => member.part.name);
                const part = slot.part.name.toLowerCase();

                if (state === 'free') {
                    return (
                        <Slot
                            key={slot.id}
                            part={slot.part.name}
                            state={state}
                            actionLabel={slot.abilities.sign_up ? `Sign up for ${part} on ${song.title}` : undefined}
                            onPress={slot.abilities.sign_up ? () => onSignUp(slot) : undefined}
                        />
                    );
                }

                if (state === 'you' && group.length > 1 && yourSlots.length > 1) {
                    return (
                        <Slot
                            key={slot.id}
                            part={partNames}
                            state={state}
                            isOpen={showPicker}
                            actionLabel={`Your parts on ${song.title}: ${listInWords(partNames.map((name) => name.toLowerCase()))}`}
                            onPress={() => onOpenChange(!isOpen)}
                        />
                    );
                }

                if (state === 'you' && slot.abilities.take_name_off) {
                    return (
                        <Slot
                            key={slot.id}
                            part={partNames}
                            state={state}
                            actionLabel={`Take your name off ${part} on ${song.title}`}
                            onPress={() => onTakeOff([slot], false)}
                        />
                    );
                }

                return (
                    <Slot key={slot.id} part={partNames} state={state} name={slot.person?.name} problem={state === 'cant-work' ? 'Not coming' : undefined} />
                );
            })}
        </SetSongRow>
    );
}

/** One jam's sheet: when and who's hosting, "Are you coming?", and the sets in running order. */
export function JamSheetView({ jamId }: { jamId: number }) {
    const { data: sheet } = useSuspenseQuery(jamQueryOptions(jamId));
    const { offerUndo, tell } = useUndo();
    const [openSongId, setOpenSongId] = useState<number | null>(null);
    const signUp = useSignUp(sheet.id, tell);
    const takeNameOff = useTakeNameOff(sheet.id, tell);
    const setAttendance = useSetAttendance(sheet.id, tell);
    const badge = jamStatus(sheet);

    const takeOff = (song: SheetSong, slots: SheetSlot[], isAll: boolean) => {
        slots.forEach((slot) => takeNameOff.mutate({ slotId: slot.id }));
        setOpenSongId(null);
        offerUndo({
            message: isAll
                ? `Took your name off ${song.title}`
                : `Took your name off ${listInWords(slots.map((slot) => slot.part.name.toLowerCase()))} on ${song.title}`,
            onUndo: () => slots.forEach((slot) => signUp.mutate({ slotId: slot.id })),
        });
    };

    return (
        <div className="flex flex-col gap-4">
            <header className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h1 className="font-display text-2xl font-bold">{sheet.name}</h1>
                    <StatusBadge status={badge.status} label={badge.label} />
                </div>
                <p className="text-sm text-muted">
                    {jamDate(sheet.starts_on)}
                    {sheet.host ? ` · hosted by ${sheet.host.kind === 'you' ? 'you' : sheet.host.name}` : ''}
                </p>
                {sheet.description ? <p className="max-w-prose text-sm">{sheet.description}</p> : null}
                {sheet.abilities.set_attendance ? <AttendanceChoice value={sheet.your_attendance} onChange={(status) => setAttendance.mutate(status)} /> : null}
            </header>

            {sheet.sets.length > 1 ? (
                <nav aria-label="Sets" className="-mx-1 flex gap-2 overflow-x-auto px-1 text-sm font-semibold">
                    {sheet.sets.map((set) => (
                        <a key={set.id} href={`#set-${set.id}`} className="flex min-h-11 shrink-0 items-center border-b-[1.5px] border-action-quiet px-0.5">
                            {set.name}
                        </a>
                    ))}
                </nav>
            ) : null}

            {sheet.sets.length === 0 ? <p className="text-sm text-muted">No sets on this sheet yet.</p> : null}

            {sheet.sets.map((set) => (
                <div key={set.id} id={`set-${set.id}`} className="scroll-mt-4">
                    <SetCard title={set.name} organiser={set.owner.name} isYours={set.owner.kind === 'you'} isTakingNames={set.is_taking_names}>
                        {set.songs.map((song) => (
                            <SongOnSheet
                                key={song.id}
                                set={set}
                                song={song}
                                isOpen={openSongId === song.id}
                                onOpenChange={(isOpen) => setOpenSongId(isOpen ? song.id : null)}
                                onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                                onTakeOff={(slots, isAll) => takeOff(song, slots, isAll)}
                            />
                        ))}
                    </SetCard>
                </div>
            ))}
        </div>
    );
}
