import { useQuery } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { authKeys, meQueryOptions, type Me } from '@/features/auth/queries';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { api } from '@/lib/api/client';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { AboutYouView } from './AboutYouView';

const sam: Me = {
    id: 5,
    name: 'Sam Okafor',
    email: 'sam@example.com',
    pending_email: null,
    email_confirmed: true,
    confirm_by: null,
    locked: false,
    invited: false,
    has_password: true,
    can_invite: true,
    is_admin: false,
    is_guest: false,
    tips: null,
    tips_seen: [],
    suggestions: true,
    person_id: 1,
    bio: null,
    photo_url: null,
    show_in_people: true,
    parts: [{ id: 4, name: 'Bass' }],
};

const photoUrl = '/api/v1/people/5/photo?v=abc';

function Page() {
    const { data: me } = useQuery(meQueryOptions());

    return me ? <AboutYouView me={me} /> : null;
}

/** Like the API: each write answers with you as you are now. */
function server(start: Me = sam) {
    let me = { ...start };

    return fakeApi((call: Call) => {
        const path = new URL(call.url).pathname;

        if (path.endsWith('/parts')) {
            return json(200, { data: [{ id: 4, name: 'Bass', is_standard: true, players: 3 }] });
        }

        if (path.endsWith('/me/about')) {
            const body = call.body as { bio?: string; show_in_people?: boolean };
            me = { ...me, ...body, bio: body.bio === undefined ? me.bio : body.bio.trim() || null };
        } else if (path.endsWith('/me/photo') && call.method === 'POST') {
            me = { ...me, photo_url: photoUrl };
        } else if (path.endsWith('/me/photo') && call.method === 'DELETE') {
            me = { ...me, photo_url: null };
        } else if (path.endsWith('/me/photo/back')) {
            me = { ...me, photo_url: photoUrl };
        }

        return json(200, { data: me });
    });
}

async function renderPage(me: Me = sam) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(authKeys.me(), me);

    await renderWithProviders(
        <UndoProvider>
            <Page />
        </UndoProvider>,
        { queryClient },
    );
}

beforeAll(() => {
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('About you', () => {
    it('saves a few words when you leave the box, counting up to 300', async () => {
        const calls = server();
        await renderPage();

        const bio = screen.getByLabelText('A few words about you');
        expect(bio).toHaveAttribute('maxLength', '300');
        await userEvent.type(bio, 'Bass most weeks.');
        expect(screen.getByText('16 / 300')).toBeInTheDocument();
        expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(0);

        await userEvent.tab();
        expect(await screen.findByText('✓ Saved')).toBeInTheDocument();
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({ bio: 'Bass most weeks.' });

        // Leaving it again without a change saves nothing more.
        await userEvent.click(bio);
        await userEvent.tab();
        expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(1);
    });

    it('adds a photo as a form, showing it while it saves', async () => {
        server();
        // jsdom can't send a file's bytes through fetch, so the client call is caught here instead.
        const post = vi.spyOn(api, 'POST').mockResolvedValue({ data: { data: { ...sam, photo_url: photoUrl } }, response: new Response() } as never);
        await renderPage();

        expect(screen.getByText('Until then, your initials')).toBeInTheDocument();
        const file = new File(['photo'], 'me.jpg', { type: 'image/jpeg' });
        await userEvent.upload(screen.getByLabelText('Add a photo'), file);

        await waitFor(() => expect(screen.getByText('Change photo')).toBeInTheDocument());
        const [path, options] = post.mock.calls[0] as unknown as [string, { body: FormData }];
        expect(path).toBe('/me/photo');
        expect(options.body.get('photo')).toBeInstanceOf(File);
        expect(document.querySelector(`img[src="${photoUrl}"]`)).not.toBeNull();
    });

    it('removes your photo with Undo, which puts it back', async () => {
        const calls = server({ ...sam, photo_url: photoUrl });
        await renderPage({ ...sam, photo_url: photoUrl });

        await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
        expect(await screen.findByText('Photo removed')).toBeInTheDocument();
        expect(screen.getByText('Add a photo')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(screen.getByText('Change photo')).toBeInTheDocument());
        expect(calls.map((call) => `${call.method} ${new URL(call.url).pathname.replace('/api/v1', '')}`)).toEqual(
            expect.arrayContaining(['DELETE /me/photo', 'POST /me/photo/back']),
        );
    });

    it('takes you out of People with one switch', async () => {
        const calls = server();
        await renderPage();

        const toggle = screen.getByRole('switch', { name: 'Show me in People' });
        expect(toggle).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(toggle);

        await waitFor(() => expect(screen.getByRole('switch', { name: 'Show me in People' })).toHaveAttribute('aria-checked', 'false'));
        expect(screen.getByText('Hidden')).toBeInTheDocument();
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({ show_in_people: false });
    });
});
