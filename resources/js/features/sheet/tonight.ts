import type { JamSheet, SheetSet, SheetSlot, SheetSong } from './queries';

export type Tonight = NonNullable<JamSheet['tonight']>;
export type SetTonight = Tonight['sets'][number];
export type Upcoming = { set: SheetSet; song: SheetSong };

/** "1st", "2nd", "3rd", "4th"… */
export function ordinal(place: number): string {
    const tens = place % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th');

    return `${place}${suffix}`;
}

/** Where each set stands tonight, by set id. Empty when the jam isn't on today. */
export function tonightBySet(sheet: JamSheet): Map<number, SetTonight> {
    return new Map((sheet.tonight?.sets ?? []).map((set) => [set.set_id, set]));
}

/** The sets in running order (the order they play, not where they sit on the sheet). */
export function setsInRunningOrder(sheet: JamSheet): { set: SheetSet; tonight: SetTonight }[] {
    const byId = new Map(sheet.sets.map((set) => [set.id, set]));

    return (sheet.tonight?.sets ?? []).flatMap((tonight) => {
        const set = byId.get(tonight.set_id);

        return set ? [{ set, tonight }] : [];
    });
}

export function isStillToCome(song: SheetSong): boolean {
    return song.played_at === null && !song.is_skipped;
}

/** The song on now first, then everything still to come, in running order. */
export function upcoming(sheet: JamSheet): Upcoming[] {
    return setsInRunningOrder(sheet)
        .filter(({ tonight }) => tonight.state === 'on_now' || tonight.state === 'to_come')
        .flatMap(({ set }) => set.songs.filter(isStillToCome).map((song) => ({ set, song })));
}

function nameOn(slot: SheetSlot): string {
    return slot.person ? (slot.person.kind === 'you' ? 'You' : slot.person.name) : '';
}

/** Who's on: "You on bass · Jo on drums". Open parts are counted apart, by `openParts`. */
export function whosOn(song: SheetSong): string {
    return song.slots
        .filter((slot) => slot.person !== null)
        .map((slot) => `${nameOn(slot)} on ${slot.part.name.toLowerCase()}`)
        .join(' · ');
}

/** "4 open parts" on the song, or null when every part is taken (agreed 2026-12-24: a count, as on the Sets cards). */
export function openParts(song: SheetSong): string | null {
    const open = song.slots.filter((slot) => slot.person === null).length;

    if (open === 0) {
        return null;
    }

    return open === 1 ? '1 open part' : `${open} open parts`;
}

/** The first open part on a song, for "Then Ace of Spades · drums open". */
export function firstFree(song: SheetSong): string | null {
    const free = song.slots.find((slot) => slot.person === null);

    return free ? `${free.part.name.toLowerCase()} open` : null;
}

/** Your parts on a song, "rhythm guitar and vocals", or null when you're not on it. */
export function yourParts(song: SheetSong): string | null {
    const yours = song.slots.filter((slot) => slot.person?.kind === 'you').map((slot) => slot.part.name.toLowerCase());

    return yours.length > 0 ? yours.join(' and ') : null;
}

/** When you're next up: how many songs away (0 is now), which song, set and part. */
export function yourNextTurn(list: Upcoming[]): { songsAway: number; set: SheetSet; song: SheetSong; part: string } | null {
    for (const [songsAway, item] of list.entries()) {
        const part = yourParts(item.song);

        if (part !== null) {
            return { songsAway, ...item, part };
        }
    }

    return null;
}

/** "You're on keys in 2 songs: Valerie, in Priya's set" */
export function yourTurnInWords(turn: NonNullable<ReturnType<typeof yourNextTurn>>, setOnNowId: number | undefined): string {
    if (turn.songsAway === 0) {
        return `You're on ${turn.part} now`;
    }

    const where = turn.set.id === setOnNowId ? '' : `, in ${turn.set.name}`;

    return turn.songsAway === 1
        ? `You're on ${turn.part} next: ${turn.song.title}${where}`
        : `You're on ${turn.part} in ${turn.songsAway} songs: ${turn.song.title}${where}`;
}
