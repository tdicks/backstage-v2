import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { barAt, clockTime, ENTER_MS, LEAVE_MS, Swap, useMovingRows } from './motion';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the display clock', () => {
    it('reads like a wall clock, in 24 hours', () => {
        expect(clockTime(new Date(2026, 11, 26, 9, 5))).toBe('09:05');
        expect(clockTime(new Date(2026, 11, 26, 22, 41))).toBe('22:41');
    });
});

describe('Swap', () => {
    it('lifts the old words away before the new ones rise in, and nothing moves on the first showing', () => {
        const { rerender, container } = render(<Swap id="paranoid">Paranoid</Swap>);
        expect(container.querySelector('.display-in, .display-out')).toBeNull();

        rerender(<Swap id="iron-man">Iron Man</Swap>);
        expect(screen.getByText('Paranoid').className).toBe('display-out');

        act(() => vi.advanceTimersByTime(LEAVE_MS));
        expect(screen.queryByText('Paranoid')).toBeNull();
        expect(screen.getByText('Iron Man').className).toBe('display-in');

        act(() => vi.advanceTimersByTime(ENTER_MS));
        expect(screen.getByText('Iron Man').className).toBe('');
    });

    it('changes words in place when the id stays the same', () => {
        const { rerender } = render(<Swap id="paranoid">Dee on drums</Swap>);
        rerender(<Swap id="paranoid">Jo on drums</Swap>);

        expect(screen.getByText('Jo on drums').className).toBe('');
    });
});

describe('useMovingRows', () => {
    it('keeps a row that went for a moment, in its old place, and marks new rows rising in', () => {
        const key = (name: string) => name;
        const { result, rerender } = renderHook(({ items }) => useMovingRows(items, key), { initialProps: { items: ['Motown', 'Alestorm'] } });
        expect(result.current.map((row) => row.motion)).toEqual(['still', 'still']);

        rerender({ items: ['Alestorm', 'Late one'] });
        expect(result.current.map((row) => [row.key, row.motion])).toEqual([
            ['Motown', 'out'],
            ['Alestorm', 'still'],
            ['Late one', 'in'],
        ]);

        act(() => vi.advanceTimersByTime(ENTER_MS));
        expect(result.current.map((row) => [row.key, row.motion])).toEqual([
            ['Alestorm', 'still'],
            ['Late one', 'still'],
        ]);
    });
});

describe('the last orders strip', () => {
    const lastOrders = { time: '23:00', at: '2026-12-26T23:00:00+00:00' };
    const at = (time: string) => new Date(`2026-12-26T${time}:00+00:00`);

    it('counts down from 15 minutes before, then says the bar is closed', () => {
        expect(barAt(lastOrders, at('22:44'))).toBeNull();
        expect(barAt(lastOrders, at('22:45'))).toEqual({ kind: 'soon', time: '23:00', minutes: 15 });
        expect(barAt(lastOrders, at('22:59'))).toEqual({ kind: 'soon', time: '23:00', minutes: 1 });
        expect(barAt(lastOrders, at('23:00'))).toEqual({ kind: 'closed' });
    });

    it('never shows at a venue without last orders', () => {
        expect(barAt(null, at('23:30'))).toBeNull();
    });
});
