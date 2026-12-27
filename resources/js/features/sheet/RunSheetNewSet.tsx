import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { NewSetCard } from './NewSetCard';
import type { JamSheet } from './queries';
import { sameSongNote } from './sameSong';
import { AddSongLine } from './SetLines';
import { useSetWrite, type SetWrite } from './setQueries';

/**
 * Starting a set from the run sheet (agreed 2026-12-27, mock-up
 * https://claude.ai/artifact/P9iSxGce1kR6jwpq6UmsRA): the same "+ Start a new set" and card as on
 * the jam's sheet, at the foot of the running order. Start set keeps the run sheet open: the set
 * goes to the end of the order, with the song search open; Done finishes it.
 */
export function RunSheetNewSet({ sheet }: { sheet: JamSheet }) {
    const { data: me } = useQuery(meQueryOptions());
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(sheet.id, tell);
    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);
    const [isStarting, setIsStarting] = useState(false);
    const [newSetId, setNewSetId] = useState<number | null>(null);
    const newSet = newSetId === null ? undefined : sheet.sets.find((set) => set.id === newSetId);

    if (!sheet.abilities.start_set || sheet.status === 'finished') {
        return null;
    }

    if (newSet) {
        const noteFor = (song: { id: number }) => sameSongNote(sheet, song.id, newSet.id);

        return (
            <section aria-label={`Songs in ${newSet.name}`} className="paper rounded-[4px] px-4 pt-3 pb-2">
                <h3 className="truncate text-heading">{newSet.name}</h3>
                {newSet.songs.length > 0 ? (
                    <ol className="mt-2 divide-y divide-rule">
                        {newSet.songs.map((song) => (
                            <li key={song.id} className="py-2 text-body">
                                <span className="font-semibold">{song.title}</span>
                                <span className="text-muted"> · {song.artist}</span>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="mt-1 text-detail text-muted">No songs yet.</p>
                )}
                <AddSongLine
                    startsOpen
                    onDone={() => setNewSetId(null)}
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
                                setNewSetId(set.id);
                                offerUndo({
                                    message: `Started ${set.name}`,
                                    onUndo: () => {
                                        setNewSetId(null);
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

    return (
        <button
            type="button"
            onClick={() => setIsStarting(true)}
            className="min-h-14 rounded-[4px] border-[1.5px] border-dashed border-desk-action/70 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
        >
            + Start a new set
        </button>
    );
}
