import { describe, expect, it } from 'vitest';
import { jamDate } from './dates';

describe('jamDate', () => {
    const today = new Date(2027, 0, 5);

    it('says the day the way people do', () => {
        expect(jamDate('2027-01-09', today)).toBe('Sat 9 Jan');
    });

    it('adds the year only when it is not this year', () => {
        expect(jamDate('2026-12-12', today)).toBe('Sat 12 Dec 2026');
    });
});
