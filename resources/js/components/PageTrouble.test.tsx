import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { renderWithProviders } from '@/lib/test/render';
import { isConnectionTrouble, PageTrouble } from './PageTrouble';

describe('PageTrouble', () => {
    it('says it can’t reach Backstage instead of a blank page, and tries again when the signal’s back (agreed 2026-12-29)', async () => {
        const reset = vi.fn();
        await renderWithProviders(<PageTrouble error={new TypeError('Failed to fetch')} reset={reset} />, { path: '/songbook' });

        expect(screen.getByRole('heading', { level: 1, name: 'Songbook' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Can’t reach Backstage' })).toHaveTextContent('The signal is too weak to load this page.');
        expect(screen.getByText('Pages you’ve already opened still show what you last saw.')).toBeInTheDocument();

        act(() => void window.dispatchEvent(new Event('online')));
        expect(reset).toHaveBeenCalledOnce();

        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(reset).toHaveBeenCalledTimes(2);
    });

    it('says the page didn’t open when the server answered with a problem', async () => {
        await renderWithProviders(<PageTrouble error={new ApiError(500, {})} reset={vi.fn()} />, { path: '/jams/4' });

        expect(screen.getByRole('heading', { level: 1, name: 'Jams' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'This page didn’t open' })).toBeInTheDocument();
        expect(screen.queryByText(/already opened/)).not.toBeInTheDocument();
    });

    it('says a page that isn’t there any more isn’t here, with nothing to try again', async () => {
        await renderWithProviders(<PageTrouble error={new ApiError(404, {})} reset={vi.fn()} />, { path: '/sets/9' });

        expect(screen.getByRole('heading', { level: 1, name: 'Sets' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'This page isn’t here' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    });

    it('tells signal trouble from the server’s answers', () => {
        expect(isConnectionTrouble(new TypeError('Failed to fetch dynamically imported module'), true)).toBe(true);
        expect(isConnectionTrouble(new Error('anything'), false)).toBe(true);
        expect(isConnectionTrouble(new ApiError(503, {}), false)).toBe(false);
        expect(isConnectionTrouble(new Error('a bug'), true)).toBe(false);
    });
});
