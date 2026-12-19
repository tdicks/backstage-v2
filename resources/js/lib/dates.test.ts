import { describe, expect, it } from 'vitest';
import { clockTime, jamDate, startTime, weekday } from './dates';

describe('jamDate', () => {
    const today = new Date(2027, 0, 5);

    it('says the day the way people do', () => {
        expect(jamDate('2027-01-09', today)).toBe('Sat 9 Jan');
    });

    it('adds the year only when it is not this year', () => {
        expect(jamDate('2026-12-12', today)).toBe('Sat 12 Dec 2026');
    });
});

describe('startTime', () => {
    it('says the time the way a poster does', () => {
        expect(startTime('20:00')).toBe('8pm');
        expect(startTime('19:30')).toBe('7:30pm');
        expect(startTime('12:00')).toBe('12pm');
        expect(startTime('00:15')).toBe('12:15am');
    });
});

describe('weekday', () => {
    it('names the day of a date', () => {
        expect(weekday('2027-01-15')).toBe('Friday');
    });
});

describe('clockTime', () => {
    it('shows a 24-hour time', () => {
        expect(clockTime(new Date(2027, 0, 9, 21, 40).toISOString())).toBe('21:40');
    });
});
