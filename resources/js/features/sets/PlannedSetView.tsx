import { LockClosedIcon } from '@heroicons/react/20/solid';
import { useKeepTappedInPlace } from '@/lib/useKeepTappedInPlace';
import { Placeholder } from '@/components/Placeholder';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import { SongOnSheet, type OpenLine } from '@/features/sheet/JamSheetView';
import { jamsQueryOptions, messageOf, useSignUp, useTakeNameOff, type SheetSet } from '@/features/sheet/queries';
import { SetOnSheet } from '@/features/sheet/SetOnSheet';
import { jamDate } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import { plannedSetOptions, plannedSheetId, useMoveSet } from './queries';

/** "Only you and Jo can see this set until scheduled": whoever runs the set, collaborates, is on a part or is asked to play one. */
function whoSees(set: SheetSet): string {
    const names = new Map<number, string>();

    const onParts = set.songs.flatMap((song) => song.slots.flatMap((slot) => [slot.person, ...slot.asks.map((ask) => ask.person)]));

    for (const person of [set.owner, ...set.helpers, ...onParts]) {
        if (person && person.kind !== 'guest' && person.kind !== 'you') {
            names.set(person.id, person.name.split(' ')[0] ?? person.name);
        }
    }

    const others = [...names.values()];
    const said = others.length > 3 ? [`${others.length} others`] : others;

    return `Only ${listInWords(['you', ...said])} can see this set until scheduled`;
}

/**
 * A planned set's own page (agreed 2026-12-21, mock-up https://claude.ai/artifact/XSSBrLWu9SbbN2Cc115CuP):
 * the set as it shows on a sheet, with its songs and parts, and "Put it on a jam" for whoever runs
 * it. Putting it on takes it to that jam's sheet, with Undo bringing it back here.
 */
export function PlannedSetView({ setId }: { setId: number }) {
    const sheetId = plannedSheetId(setId);
    const { data: sheet, error, isPending } = useQuery(plannedSetOptions(setId));
    const set = sheet?.sets[0];
    const [open, setOpen] = useState<OpenLine | null>(null);
    useKeepTappedInPlace(open);
    const { offerUndo, tell } = useUndo();
    const signUp = useSignUp(sheetId, tell);
    const takeNameOff = useTakeNameOff(sheetId, tell);
    const moveSet = useMoveSet(tell);
    const navigate = useNavigate();
    const { data: jams } = useQuery({ ...jamsQueryOptions(), enabled: set?.abilities.put_on_jam === true });
    const upcoming = (jams?.jams ?? []).filter((jam) => jam.status !== 'finished').sort((a, b) => a.starts_on.localeCompare(b.starts_on));

    // Someone else put it on a jam: it lives on that sheet now.
    const onJam = set?.jam_id ?? null;
    useEffect(() => {
        if (onJam !== null) {
            void navigate({ to: '/jams/$jamId', params: { jamId: onJam }, hash: `set-${setId}`, replace: true });
        }
    }, [onJam, setId, navigate]);

    if (isPending) {
        return <Placeholder label="Opening the set" rows={1} shape="card" />;
    }

    if (sheet === undefined) {
        return <p className="text-desk-muted">{messageOf(error, "Couldn't open that set.")}</p>;
    }

    if (set === undefined) {
        return <p className="text-desk-muted">Deleted.</p>;
    }

    const putOn = (jam: { id: number; name: string }) =>
        void moveSet
            .mutateAsync({ setId, fromJamId: null, toJamId: jam.id })
            .then(() => {
                void navigate({ to: '/jams/$jamId', params: { jamId: jam.id }, hash: `set-${setId}` });
                offerUndo({
                    message: `Scheduled ${set.name} for ${jam.name}`,
                    onUndo: () =>
                        void moveSet
                            .mutateAsync({ setId, fromJamId: jam.id, toJamId: null })
                            .then(() => navigate({ to: '/sets/$setId', params: { setId } }))
                            .catch(() => null),
                });
            })
            .catch(() => null);

    return (
        <div className="flex flex-col gap-3">
            <SetOnSheet
                jamId={sheetId}
                set={set}
                isJamTakingNames={false}
                note={
                    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
                        <LockClosedIcon className="size-3.5 flex-none" aria-hidden="true" />
                        {whoSees(set)}
                    </p>
                }
            >
                {set.songs.map((song) => (
                    <SongOnSheet
                        key={song.id}
                        jamId={sheetId}
                        set={set}
                        song={song}
                        open={open?.songId === song.id ? open : null}
                        onOpen={setOpen}
                        onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                        onTakeOff={(slot) => {
                            takeNameOff.mutate({ slotId: slot.id });
                            setOpen(null);
                        }}
                    />
                ))}
            </SetOnSheet>
            {set.abilities.put_on_jam ? (
                <section aria-label="Schedule for a jam" className="paper rounded-[4px] px-4 py-3">
                    <h2 className="font-semibold">Schedule for a jam</h2>
                    {jams === undefined ? (
                        <p className="mt-1 text-sm text-muted">Finding jams…</p>
                    ) : upcoming.length === 0 ? (
                        <p className="mt-1 text-sm text-muted">No jams coming up yet.</p>
                    ) : (
                        <ul className="mt-1">
                            {upcoming.map((jam) => (
                                <li key={jam.id} className="border-t border-rule first:border-t-0">
                                    <button
                                        type="button"
                                        disabled={moveSet.isPending}
                                        onClick={() => putOn(jam)}
                                        aria-label={`Schedule for ${jam.name}, ${jamDate(jam.starts_on)}`}
                                        className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-ink"
                                    >
                                        <span className="min-w-0">
                                            {jamDate(jam.starts_on)} · {jam.name}
                                        </span>
                                        <span className="flex-none font-semibold text-action-ink">Schedule →</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            ) : null}
        </div>
    );
}
