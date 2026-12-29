import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onlineManager } from '@tanstack/react-query';
import { Placeholder, PLACEHOLDER_DELAY_MS } from './Placeholder';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('Placeholder', () => {
    it('says it can’t reach Backstage in place of a page’s cards while there’s no signal (agreed 2026-12-29)', () => {
        act(() => onlineManager.setOnline(false));
        render(<Placeholder label="Loading the songbook" rows={3} shape="card" />);

        expect(screen.getByRole('region', { name: 'Can’t reach Backstage' })).toHaveTextContent('loads by itself when the signal’s back');
        expect(screen.queryByRole('status')).not.toBeInTheDocument();

        act(() => onlineManager.setOnline(true));
        expect(screen.getByRole('status', { name: 'Loading the songbook' })).toBeInTheDocument();
    });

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
