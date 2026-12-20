import type { SheetSet } from './queries';

/** A set's parts with nobody on them and nobody asked, out of all its parts. */
export function freePartsOf(set: SheetSet): { free: number; total: number } {
    const slots = set.songs.flatMap((song) => song.slots);

    return { free: slots.filter((slot) => slot.person === null && slot.asks.length === 0).length, total: slots.length };
}
