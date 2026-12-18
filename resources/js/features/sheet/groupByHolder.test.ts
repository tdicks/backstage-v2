import { describe, expect, it } from 'vitest';
import { groupByHolder } from './groupByHolder';

type TestSlot = { part: string; holder: string | null };

const parts = (groups: TestSlot[][]) => groups.map((group) => group.map((slot) => slot.part).join('+'));

describe('groupByHolder', () => {
    it("puts one person's parts together where their first part is", () => {
        const slots: TestSlot[] = [
            { part: 'Vocals', holder: 'Priya' },
            { part: 'Guitar', holder: null },
            { part: 'Rhythm', holder: 'Priya' },
            { part: 'Bass', holder: 'you' },
            { part: 'Keys', holder: null },
        ];

        expect(parts(groupByHolder(slots, (slot) => slot.holder))).toEqual(['Vocals+Rhythm', 'Guitar', 'Bass', 'Keys']);
    });

    it('keeps free slots apart even when they are next to each other', () => {
        const slots: TestSlot[] = [
            { part: 'Guitar', holder: null },
            { part: 'Keys', holder: null },
        ];

        expect(parts(groupByHolder(slots, (slot) => slot.holder))).toEqual(['Guitar', 'Keys']);
    });
});
