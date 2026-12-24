import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { useSlideIntoPlace } from '@/lib/motion';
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
    'inline-flex size-11 shrink-0 items-center justify-center rounded-[3px] border border-line text-input focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-30';

/**
 * Song order, inside its row in a set's Options (agreed 2026-12-23): one line a song, with a grip
 * to drag and ↑ ↓ arrows. Each move is handed to `onReorder` as it happens, with the song moved and
 * whether it went up; the row closes like any other, so there is no Done.
 */
export function ReorderSongs({ set, onReorder }: { set: SheetSet; onReorder: (songs: SheetSong[], moved: SheetSong, wentUp: boolean) => void }) {
    // While dragging, the order the person sees before they let go.
    const [dragging, setDragging] = useState<{ songId: number; songs: SheetSong[] } | null>(null);
    const rows = useRef(new Map<number, HTMLLIElement>());
    const songs = dragging?.songs ?? set.songs;
    // The song last moved with the arrows glows as it slides; while dragging, the others slide aside.
    const [lastMovedId, setLastMovedId] = useState<number | null>(null);
    const slideRef = useSlideIntoPlace(
        songs.map((song) => song.id),
        dragging ? null : lastMovedId,
    );

    const move = (from: number, to: number) => {
        const moved = moveSong(set.songs, from, to);
        const song = set.songs[from];

        if (moved && song) {
            setLastMovedId(song.id);
            onReorder(moved, song, to < from);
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
        const song = set.songs.find((candidate) => candidate.id === dragging?.songId);

        if (dragging !== null && song && dragging.songs.some((candidate, index) => candidate.id !== set.songs[index]?.id)) {
            const wasAt = set.songs.indexOf(song);
            const isAt = dragging.songs.findIndex((candidate) => candidate.id === song.id);
            onReorder(dragging.songs, song, isAt < wasAt);
        }

        setDragging(null);
    };

    return (
        <div role="group" aria-label={`Song order of ${set.name}`}>
            <ol>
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

                                slideRef(song.id)(row);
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
                                    className="flex h-11 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-heading text-muted select-none"
                                >
                                    ≡
                                </span>
                            )}
                            <span className="min-w-0 flex-1 py-2 text-body">
                                <span className="block font-semibold">{song.title}</span>
                                <span className="mt-1 block text-detail text-muted">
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
