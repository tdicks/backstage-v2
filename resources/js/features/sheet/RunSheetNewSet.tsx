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
 * Starting a set from the run sheet (agreed 2026-12-27, mock-ups
 * https://claude.ai/artifact/P9iSxGce1kR6jwpq6UmsRA and https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v):
 * the same "+ Start a new set" and card as on the jam's sheet, at the end of Still to come. Start
 * set keeps the run sheet open: the set opens in its place in the order with the song search open
 * (`NewSetSongs`); Done folds it back into an ordinary row.
 */
export function RunSheetNewSet({ sheet, onStarted }: { sheet: JamSheet; onStarted: (setId: number | null) => void }) {
    const { data: me } = useQuery(meQueryOptions());
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(sheet.id, tell);
    const [isStarting, setIsStarting] = useState(false);

    if (!sheet.abilities.start_set || sheet.status === 'finished') {
        return null;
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
                        <li key={song.id} className="py-2 text-body">
                            <span className="font-semibold">{song.title}</span>
                            <span className="text-muted"> · {song.artist}</span>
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
