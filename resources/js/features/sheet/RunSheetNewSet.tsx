import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { FreeJamForm, useFreeJams } from './FreeJam';
import { NewSetCard } from './NewSetCard';
import type { JamSheet } from './queries';
import { sameSongNote } from './sameSong';
import { RunSheetSong } from './RunSheetSong';
import { AddSongLine } from './SetLines';
import { useSetWrite, type SetWrite } from './setQueries';

/**
 * Starting a set from the run sheet (agreed 2026-12-27, mock-ups
 * https://claude.ai/artifact/P9iSxGce1kR6jwpq6UmsRA and https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v):
 * the same "+ Start a new set" and card as on the jam's sheet, at the end of Still to come. Start
 * set keeps the run sheet open: the set opens in its place in the order with the song search open
 * (`NewSetSongs`); Done folds it back into an ordinary row. Beside it, the host's "+ Free jam"
 * (user decision 2027-01-02) adds a free jam to the end of the order.
 */
export function RunSheetNewSet({ sheet, onStarted }: { sheet: JamSheet; onStarted: (setId: number | null) => void }) {
    const { data: me } = useQuery(meQueryOptions());
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(sheet.id, tell);
    const [isStarting, setIsStarting] = useState(false);
    const [isAddingFreeJam, setIsAddingFreeJam] = useState(false);
    const freeJams = useFreeJams(sheet);
    const canStartSet = sheet.abilities.start_set;
    // The host and admins add free jams, on any day (user decision 2027-01-02).
    const canAddFreeJam = sheet.abilities.plan;

    if ((!canStartSet && !canAddFreeJam) || sheet.status === 'finished') {
        return null;
    }

    if (isAddingFreeJam) {
        return (
            <FreeJamForm
                jamId={sheet.id}
                action="Add to the order"
                isSaving={freeJams.isPending}
                onCancel={() => setIsAddingFreeJam(false)}
                onSave={(details) => void freeJams.add(details).then((added) => added && setIsAddingFreeJam(false))}
            />
        );
    }

    if (isStarting) {
        return (
            <NewSetCard
                suggestedName={me ? `${me.name}'s set` : 'Your set'}
                actionLabel="Start set"
                isSaving={setWrite.isPending}
                onCancel={() => setIsStarting(false)}
                onSave={(name) =>
                    void setWrite
                        .mutateAsync({ kind: 'start', name })
                        .then((set) => {
                            setIsStarting(false);

                            if (set) {
                                onStarted(set.id);
                                offerUndo({
                                    message: `Started ${set.name}`,
                                    onUndo: () => {
                                        onStarted(null);
                                        setWrite.mutate({ kind: 'rub-out-set', setId: set.id });
                                    },
                                });
                            }
                        })
                        .catch(() => null)
                }
            />
        );
    }

    const dashed =
        'min-h-14 rounded-[4px] border-[1.5px] border-dashed font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink';

    return (
        <div className={cn('grid gap-2', canStartSet && canAddFreeJam && 'grid-cols-2')}>
            {canStartSet ? (
                <button type="button" onClick={() => setIsStarting(true)} className={cn(dashed, 'border-desk-action/70 text-desk-action')}>
                    + Start a new set
                </button>
            ) : null}
            {canAddFreeJam ? (
                <button type="button" onClick={() => setIsAddingFreeJam(true)} className={cn(dashed, 'border-free-jam-soft/70 text-free-jam-soft')}>
                    + Free jam
                </button>
            ) : null}
        </div>
    );
}

/** A set just started, open in its place in the order: its songs, and the song search to add more. */
export function NewSetSongs({ sheet, setId, onDone }: { sheet: JamSheet; setId: number; onDone: () => void }) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(sheet.id, tell);
    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);
    const newSet = sheet.sets.find((set) => set.id === setId);

    if (!newSet) {
        return null;
    }

    const noteFor = (song: { id: number }) => sameSongNote(sheet, song.id, newSet.id);

    return (
        <section aria-label={`Songs in ${newSet.name}`} className="pt-1">
            {newSet.songs.length > 0 ? (
                <ol className="divide-y divide-rule">
                    {newSet.songs.map((song) => (
                        <li key={song.id} className="py-1.5">
                            <RunSheetSong sheet={sheet} set={newSet} song={song} />
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="py-2 text-detail text-muted">No songs yet.</p>
            )}
            <AddSongLine
                startsOpen
                onDone={onDone}
                noteFor={noteFor}
                onAdd={(song) => {
                    const before = new Set(newSet.songs.map((existing) => existing.id));

                    void write({ kind: 'add-song', setId: newSet.id, songId: song.id }).then((updated) => {
                        const added = updated?.songs.find((candidate) => !before.has(candidate.id));

                        if (added) {
                            offerUndo({ message: `Added ${song.title}`, onUndo: () => void write({ kind: 'rub-out-song', setSongId: added.id }) });
                        }
                    });
                }}
            />
        </section>
    );
}
