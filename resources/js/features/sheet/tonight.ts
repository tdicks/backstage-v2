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

/** "You on bass · Jo on drums · keys free" */
export function whosOn(song: SheetSong): string {
    return song.slots.map((slot) => (slot.person ? `${nameOn(slot)} on ${slot.part.name.toLowerCase()}` : `${slot.part.name.toLowerCase()} free`)).join(' · ');
}

/** The first free part on a song, for "Then Ace of Spades · drums free". */
export function firstFree(song: SheetSong): string | null {
    const free = song.slots.find((slot) => slot.person === null);

    return free ? `${free.part.name.toLowerCase()} free` : null;
}

/** When you're next up: how many songs away (0 is now), which song, set and part. */
export function yourNextTurn(list: Upcoming[]): { songsAway: number; set: SheetSet; song: SheetSong; part: string } | null {
    for (const [songsAway, item] of list.entries()) {
        const yours = item.song.slots.filter((slot) => slot.person?.kind === 'you').map((slot) => slot.part.name.toLowerCase());

        if (yours.length > 0) {
            return { songsAway, ...item, part: yours.join(' and ') };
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
