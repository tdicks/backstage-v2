import { clockTime } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import type { JamSheet, SheetSet } from './queries';

export type SameSongNote = { text: string; isPlayed: boolean };

/** The other sets at this jam with the same song on them, in sheet order. */
export function otherSetsWith(sheet: JamSheet | undefined, songId: number, exceptSetId: number): { set: SheetSet; playedAt: string | null }[] {
    return (sheet?.sets ?? []).flatMap((set) => {
        const copy = set.id === exceptSetId ? undefined : set.songs.find((song) => song.song_id === songId);

        return copy ? [{ set, playedAt: copy.played_at }] : [];
    });
}

/**
 * What to say about a song that another set at this jam already has: "Played tonight in Heavy hour
 * · 21:40" once it's been played, otherwise "Also on Priya's set". It can still go on (agreed
 * 2026-12-20): the note just makes sure it's noticed.
 */
export function sameSongNote(sheet: JamSheet | undefined, songId: number, exceptSetId: number): SameSongNote | null {
    const others = otherSetsWith(sheet, songId, exceptSetId);
    const played = others.find((other) => other.playedAt !== null);

    if (played?.playedAt) {
        return { text: `Played ${sheet?.day_word ?? 'tonight'} in ${played.set.name} · ${clockTime(played.playedAt)}`, isPlayed: true };
    }

    return others.length > 0 ? { text: `Also on ${listInWords(others.map((other) => other.set.name))}`, isPlayed: false } : null;
}
