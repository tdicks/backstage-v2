import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authKeys, type Me } from '@/features/auth/queries';
import { fakeApi, json } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { PreferencesView } from './PreferencesView';

afterEach(() => vi.unstubAllGlobals());

describe('You › Preferences', () => {
    it('turns tips off', async () => {
        const me = { name: 'Sam', tips: true, tips_seen: ['home'] } as Me;
        const calls = fakeApi(() => json(200, { data: { ...me, tips: false } }));
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(authKeys.me(), me);
        await renderWithProviders(<PreferencesView me={me} />, { queryClient });

        await userEvent.click(screen.getByRole('switch', { name: 'Tips' }));

        await waitFor(() => expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ on: false }));
    });

    it('turns suggestions from what you’ve played off (agreed 2026-12-30)', async () => {
        const me = { name: 'Sam', tips: true, tips_seen: ['home'], suggestions: true } as Me;
        const calls = fakeApi(() => json(200, { data: { ...me, suggestions: false } }));
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(authKeys.me(), me);
        await renderWithProviders(<PreferencesView me={me} />, { queryClient });

        const toggle = screen.getByRole('switch', { name: 'Suggestions from what you’ve played' });
        expect(toggle).toHaveAttribute('aria-checked', 'true');
        await userEvent.click(toggle);

        await waitFor(() => expect(calls.find((call) => call.method === 'PUT' && call.url.endsWith('/me/suggestions'))?.body).toEqual({ on: false }));
    });

    it('shows all tips again', async () => {
        const me = { name: 'Sam', tips: true, tips_seen: ['home', 'set'] } as Me;
        const calls = fakeApi(() => json(200, { data: { ...me, tips_seen: [] } }));
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(authKeys.me(), me);
        await renderWithProviders(<PreferencesView me={me} />, { queryClient });

        await userEvent.click(screen.getByRole('button', { name: 'Show all tips again' }));

        await waitFor(() => expect(screen.getByText('Each page will show its tips again.')).toBeInTheDocument());
        expect(calls.some((call) => call.method === 'DELETE' && call.url.endsWith('/me/tips/seen'))).toBe(true);
    });
});
