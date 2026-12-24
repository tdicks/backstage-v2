import { describe, expect, it } from 'vitest';
import { byMonth, clockTime, jamDate, monthHeading, startTime, timeSpan, weekday } from './dates';

describe('jamDate', () => {
    const today = new Date(2027, 0, 5);

    it('says the day the way people do', () => {
        expect(jamDate('2027-01-09', today)).toBe('Sat 9 Jan');
    });

    it('adds the year only when it is not this year', () => {
        expect(jamDate('2026-12-12', today)).toBe('Sat 12 Dec 2026');
    });
});

describe('timeSpan', () => {
    it('joins the start and end, saying midnight for 00:00, or gives just the start', () => {
        expect(timeSpan('20:00', '00:00')).toBe('8pm–midnight');
        expect(timeSpan('19:30', '23:30')).toBe('7:30pm–11:30pm');
        expect(timeSpan('20:00', null)).toBe('8pm');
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

describe('months', () => {
    const today = new Date(2026, 11, 24);

    it('heads a month with its year only when it is not this year', () => {
        expect(monthHeading('2026-12-31', today)).toBe('December');
        expect(monthHeading('2027-01-08', today)).toBe('January 2027');
    });

    it('groups things coming up by month, keeping their order, and leaves out empty months', () => {
        const dates = ['2026-12-31', '2027-01-08', '2027-01-22', '2027-03-05'];

        expect(byMonth(dates, (date) => date, today).map(({ heading, items }) => [heading, items])).toEqual([
            ['December', ['2026-12-31']],
            ['January 2027', ['2027-01-08', '2027-01-22']],
            ['March 2027', ['2027-03-05']],
        ]);
    });

    it('can leave the year off a date under a month heading', () => {
        expect(jamDate('2027-01-08', today, false)).toBe('Fri 8 Jan');
    });
});
