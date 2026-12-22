import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Placeholder, PLACEHOLDER_DELAY_MS } from './Placeholder';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('Placeholder', () => {
    it('holds the space at once but only shows once loading takes a moment', () => {
        render(<Placeholder label="Opening the songbook" rows={3} shape="card" />);
        const placeholder = screen.getByRole('status', { name: 'Opening the songbook' });

        expect(placeholder).toHaveClass('invisible');
        expect(placeholder.querySelectorAll('li')).toHaveLength(3);

        act(() => vi.advanceTimersByTime(PLACEHOLDER_DELAY_MS));

        expect(placeholder).not.toHaveClass('invisible');
        expect(placeholder).toHaveClass('placeholder-pulse');
    });
});
