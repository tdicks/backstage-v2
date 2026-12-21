import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '@/lib/cn';
import type { SheetSet, SheetSong } from './queries';

/** Played and skipped songs stay where they are (the night has moved past them). */
function isFixed(song: SheetSong): boolean {
    return song.played_at !== null || song.is_skipped;
}

/**
 * The order with the song at `from` moved to `to`, or null when that would shift a played or
 * skipped song from its place.
 */
export function moveSong(songs: SheetSong[], from: number, to: number): SheetSong[] | null {
    const song = songs[from];

    if (song === undefined || to < 0 || to >= songs.length || from === to || isFixed(song)) {
        return null;
    }

    const moved = [...songs];
    moved.splice(from, 1);
    moved.splice(to, 0, song);

    return songs.every((candidate, index) => !isFixed(candidate) || moved[index] === candidate) ? moved : null;
}

const arrow =
    'inline-flex size-10 shrink-0 items-center justify-center rounded-[3px] border border-line text-base focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-30';

/**
 * Reorder songs: the set folds to one line per song, with a grip to drag and ↑ ↓ arrows. Each move
 * is handed to `onReorder` as it happens; Done hands back to the full set (agreed 2026-12-21).
 */
export function ReorderSongs({ set, onReorder, onDone }: { set: SheetSet; onReorder: (songs: SheetSong[]) => void; onDone: () => void }) {
    // While dragging, the order the person sees before they let go.
    const [dragging, setDragging] = useState<{ songId: number; songs: SheetSong[] } | null>(null);
    const rows = useRef(new Map<number, HTMLLIElement>());
    const songs = dragging?.songs ?? set.songs;

    const move = (from: number, to: number) => {
        const moved = moveSong(set.songs, from, to);

        if (moved) {
            onReorder(moved);
        }
    };

    const startDrag = (event: ReactPointerEvent, song: SheetSong) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging({ songId: song.id, songs: set.songs });
    };

    const drag = (event: ReactPointerEvent) => {
        if (dragging === null) {
            return;
        }

        const from = dragging.songs.findIndex((song) => song.id === dragging.songId);
        // The row whose middle the pointer has passed.
        const to = dragging.songs.reduce((target, song, index) => {
            const box = rows.current.get(song.id)?.getBoundingClientRect();

            return box && event.clientY > box.top + box.height / 2 ? index : target;
        }, 0);
        const moved = moveSong(dragging.songs, from, Math.max(to, 0));

        if (moved) {
            setDragging({ ...dragging, songs: moved });
        }
    };

    const drop = () => {
        if (dragging !== null && dragging.songs.some((song, index) => song.id !== set.songs[index]?.id)) {
            onReorder(dragging.songs);
        }

        setDragging(null);
    };

    return (
        <div role="group" aria-label={`Reordering ${set.name}`}>
            <p className="flex items-center gap-2 bg-action-soft px-4 py-1.5 text-xs font-semibold text-action-ink">
                <span aria-hidden="true">⇅</span>
                <span>Reordering {set.name}</span>
                <button
                    type="button"
                    onClick={onDone}
                    className="ml-auto inline-flex min-h-8 items-center rounded-[3px] bg-ink px-3 text-xs font-semibold text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    Done
                </button>
            </p>
            <ol className="px-4 pb-1">
                {songs.map((song, index) => {
                    const fixed = isFixed(song);

                    return (
                        <li
                            key={song.id}
                            ref={(row) => {
                                if (row) {
                                    rows.current.set(song.id, row);
                                } else {
                                    rows.current.delete(song.id);
                                }
                            }}
                            className={cn(
                                'flex min-h-[52px] items-center gap-2 border-b border-rule last:border-b-0',
                                dragging?.songId === song.id && '-mx-2 rounded-[3px] bg-you-soft px-2 shadow-lg',
                            )}
                        >
                            {fixed ? (
                                <span className="w-6 shrink-0" />
                            ) : (
                                <span
                                    aria-hidden="true"
                                    onPointerDown={(event) => startDrag(event, song)}
                                    onPointerMove={drag}
                                    onPointerUp={drop}
                                    onPointerCancel={() => setDragging(null)}
                                    className="flex h-11 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-lg text-muted select-none"
                                >
                                    ≡
                                </span>
                            )}
                            <span className="min-w-0 flex-1 py-1.5 leading-tight">
                                <span className="block font-semibold">{song.title}</span>
                                <span className="block text-xs text-muted">
                                    {song.artist}
                                    {fixed ? <span className="font-semibold"> · {song.is_skipped ? 'Skipped' : 'Played'}, stays here</span> : null}
                                </span>
                            </span>
                            {fixed ? null : (
                                <>
                                    <button
                                        type="button"
                                        aria-label={`Move ${song.title} up`}
                                        disabled={moveSong(set.songs, index, index - 1) === null}
                                        onClick={() => move(index, index - 1)}
                                        className={arrow}
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`Move ${song.title} down`}
                                        disabled={moveSong(set.songs, index, index + 1) === null}
                                        onClick={() => move(index, index + 1)}
                                        className={arrow}
                                    >
                                        ↓
                                    </button>
                                </>
                            )}
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
