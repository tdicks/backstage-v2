import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authKeys, type Me } from '@/features/auth/queries';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { usePageTips } from './PageTips';
import { pageTips, type TipPage } from './tips';

function Page({ page, isPaused = false }: { page: TipPage; isPaused?: boolean }) {
    const tips = usePageTips(page, { isPaused });

    return (
        <div>
            <h1>Title</h1>
            {tips.button}
            {tips.note}
        </div>
    );
}

async function renderPage(page: TipPage, me: Partial<Me>, isPaused = false): Promise<Call[]> {
    const queryClient = createTestQueryClient();
    // Answers like the server: yourself, with the change made.
    const calls = fakeApi((call) => {
        const current = queryClient.getQueryData<Me>(authKeys.me()) as Me;
        const body = call.body as { on?: boolean; page?: string } | null;
        const changed = body?.on !== undefined ? { tips: body.on } : body?.page ? { tips_seen: [...current.tips_seen, body.page] } : {};

        return json(200, { data: { ...current, ...changed } });
    });
    queryClient.setQueryData(authKeys.me(), { name: 'Sam', tips: null, tips_seen: [], ...me } as Me);
    await renderWithProviders(<Page page={page} isPaused={isPaused} />, { queryClient });

    return calls;
}

/** A page's tip by its place, as the page shows it. */
const tip = (page: TipPage, index: number): string => pageTips[page][index] ?? '';

const sent = (calls: Call[], method: string, path: string) => calls.find((call) => call.method === method && new URL(call.url).pathname.endsWith(path));

afterEach(() => vi.unstubAllGlobals());

describe('Intro tips', () => {
    it('asks on Home first, and Yes please shows Home’s tips one at a time', async () => {
        const calls = await renderPage('home', { tips: null });

        expect(screen.getByText('Would you like tips as you find your way around?')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Yes please' }));

        await waitFor(() => expect(sent(calls, 'PUT', '/me/tips')?.body).toEqual({ on: true }));
        expect(screen.getByText(tip('home', 0))).toBeInTheDocument();
        expect(screen.getByText('1 of 2')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(screen.getByText(tip('home', 1))).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Got it' }));

        await waitFor(() => expect(sent(calls, 'POST', '/me/tips/seen')?.body).toEqual({ page: 'home' }));
        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Tips for this page' })).toBeInTheDocument();
    });

    it('says where tips live after No thanks, then stays quiet', async () => {
        const calls = await renderPage('home', { tips: null });

        await userEvent.click(screen.getByRole('button', { name: 'No thanks' }));
        await waitFor(() => expect(sent(calls, 'PUT', '/me/tips')?.body).toEqual({ on: false }));
        expect(screen.getByText(/No problem/)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Tips for this page' })).not.toBeInTheDocument();
        expect(sent(calls, 'POST', '/me/tips/seen')).toBeUndefined();
    });

    it('only asks on Home', async () => {
        await renderPage('jam', { tips: null });

        expect(screen.queryByRole('note')).not.toBeInTheDocument();
    });

    it('shows a page’s tips the first time, and not once seen', async () => {
        await renderPage('set', { tips: true, tips_seen: ['home'] });
        expect(screen.getByText(tip('set', 0))).toBeInTheDocument();
    });

    it('stays quiet on a seen page until the question mark is tapped, without marking anything', async () => {
        const calls = await renderPage('set', { tips: true, tips_seen: ['set'] });

        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Tips for this page' }));
        expect(screen.getByText(tip('set', 0))).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Got it' }));

        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        expect(sent(calls, 'POST', '/me/tips/seen')).toBeUndefined();
    });

    it('keeps quiet with tips off, with no question mark either (user decision 2026-12-31)', async () => {
        await renderPage('songbook', { tips: false });
        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Tips for this page' })).not.toBeInTheDocument();
    });

    it('keeps a jam’s tips back while the jam is on', async () => {
        await renderPage('jam', { tips: true }, true);
        expect(screen.queryByRole('note')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Tips for this page' })).toBeInTheDocument();
    });
});
