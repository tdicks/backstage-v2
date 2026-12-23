import type { SheetSet } from './queries';

/**
 * Someone else's set looks the same to the jam's host and admins as to everyone else until they tap
 * Edit (agreed 2026-12-21): the API says they can change it (`edit_as`), and this hides those
 * controls until then. Ticking songs off and their own name stay as they are.
 */
export function asShown(set: SheetSet, isEditing: boolean): SheetSet {
    if (set.edit_as === null || isEditing) {
        return set;
    }

    return {
        ...set,
        abilities: { ...set.abilities, manage: false, rename: false, manage_helpers: false, hand_over: false, ask_to_play: false, feature: false },
        songs: set.songs.map((song) => ({
            ...song,
            slots: song.slots.map((slot) =>
                slot.abilities.take_name_off && slot.person?.kind !== 'you' ? { ...slot, abilities: { ...slot.abilities, take_name_off: false } } : slot,
            ),
        })),
    };
}
