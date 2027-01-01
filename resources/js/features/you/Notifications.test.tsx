import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { NotificationSettingsView } from './NotificationSettingsView';
import * as phone from './phone';
import type { NotificationSettings } from './queries';

vi.mock('./phone', () => ({
    phoneState: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    currentSubscription: vi.fn(),
}));

const settings: NotificationSettings = {
    groups: [
        { group: 'asks', label: 'Asks for you', description: 'Asked to play, asked for your part, or a part you’re interested in comes free', phone: true },
        { group: 'sets', label: 'Sets', description: 'Sign-ups, answers to your asks, swaps on sets you run, sets looking for a part you play', phone: false },
    ],
    pushPublicKey: 'BKey',
};

const sent = (calls: Call[], method: string, path: string) => calls.find((call) => call.method === method && new URL(call.url).pathname.endsWith(path));

beforeEach(() => vi.mocked(phone.phoneState).mockResolvedValue('off'));
afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe('Notifications', () => {
    it('turns a group on for your phone', async () => {
        const calls = fakeApi(() => json(200, { data: settings.groups.map((group) => ({ ...group, phone: true })), meta: { push_public_key: 'BKey' } }));
        await renderWithProviders(<NotificationSettingsView settings={settings} />);

        const sets = screen.getByRole('switch', { name: 'Sets on your phone' });
        expect(sets).toHaveAttribute('aria-checked', 'false');
        await userEvent.click(sets);

        await waitFor(() => expect(sent(calls, 'PUT', '/me/notifications')?.body).toEqual({ group: 'sets', phone: true }));
    });

    it('signs this phone up when you turn notifications on', async () => {
        vi.mocked(phone.subscribe).mockResolvedValue({ endpoint: 'https://push.example.com/abc', keys: { p256dh: 'key', auth: 'token' } });
        const calls = fakeApi(() => new Response(null, { status: 204 }));
        await renderWithProviders(<NotificationSettingsView settings={settings} />);

        vi.mocked(phone.phoneState).mockResolvedValue('on');
        await userEvent.click(await screen.findByRole('button', { name: 'Turn on phone notifications' }));

        expect(phone.subscribe).toHaveBeenCalledWith('BKey');
        await waitFor(() =>
            expect(sent(calls, 'POST', '/me/push-subscriptions')?.body).toEqual({
                endpoint: 'https://push.example.com/abc',
                keys: { p256dh: 'key', auth: 'token' },
                content_encoding: 'aes128gcm',
            }),
        );
        expect(await screen.findByRole('button', { name: 'Turn off on this phone' })).toBeInTheDocument();
    });

    it("says so when notifications weren't allowed", async () => {
        vi.mocked(phone.subscribe).mockResolvedValue(null);
        fakeApi(() => new Response(null, { status: 204 }));
        await renderWithProviders(<NotificationSettingsView settings={settings} />);

        await userEvent.click(await screen.findByRole('button', { name: 'Turn on phone notifications' }));

        expect(await screen.findByText("Notifications weren't allowed, so this phone won't get them.")).toBeInTheDocument();
    });

    it('tells iPhone users to add Backstage to the Home Screen first', async () => {
        vi.mocked(phone.phoneState).mockResolvedValue('needs-home-screen');
        fakeApi(() => json(200, {}));
        await renderWithProviders(<NotificationSettingsView settings={settings} />);

        expect(await screen.findByText(/add Backstage to your Home Screen first/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Turn on phone notifications' })).not.toBeInTheDocument();
    });

    it("says when the server isn't set up for phone notifications", async () => {
        fakeApi(() => json(200, {}));
        await renderWithProviders(<NotificationSettingsView settings={{ ...settings, pushPublicKey: null }} />);

        expect(await screen.findByText("Phone notifications aren't set up on Backstage yet.")).toBeInTheDocument();
    });
});
