/**
 * Groups a song's slots so one person's parts show as one note. A group sits where that
 * person's first part is; slots nobody holds stay on their own, in order.
 */
export function groupByHolder<T>(slots: readonly T[], holderOf: (slot: T) => string | null): T[][] {
    const groups: T[][] = [];
    const byHolder = new Map<string, T[]>();

    for (const slot of slots) {
        const holder = holderOf(slot);
        const existing = holder === null ? undefined : byHolder.get(holder);

        if (existing) {
            existing.push(slot);

            continue;
        }

        const group = [slot];
        groups.push(group);

        if (holder !== null) {
            byHolder.set(holder, group);
        }
    }

    return groups;
}
