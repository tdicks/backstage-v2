import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '@/features/auth/queries';
import { fakeApi, json, type Call } from '@/features/sheet/testServer';
import { renderWithProviders } from '@/lib/test/render';
import { ConfirmEmailNote } from './ConfirmEmailNote';
import { InviteView, timeLeft } from './InviteView';
import { YourDetailsView } from './YourDetailsView';

const sam: Me = {
    id: 5,
    name: 'Sam Taylor',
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
    parts: [],
};

const sent = (calls: Call[], method: string, path: string) => calls.find((call) => call.method === method && new URL(call.url).pathname.endsWith(path));

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Confirm your email note', () => {
    it('nudges someone invited, with days left, and sends the link again', async () => {
        const calls = fakeApi(() => json(202, { message: 'Sent.' }));
        const unconfirmed = {
            ...sam,
            email_confirmed: false,
            invited: true,
            can_invite: false,
            confirm_by: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        };

        await renderWithProviders(<ConfirmEmailNote me={unconfirmed} />);
        expect(await screen.findByText(/We sent a link to sam@example.com. Confirm any time in the next 10 days./)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Send again' }));

        expect(await screen.findByRole('button', { name: 'Sent again' })).toBeInTheDocument();
        expect(sent(calls, 'POST', '/me/email/confirmation')).toBeDefined();
        expect(screen.getByRole('link', { name: 'Change email' })).toHaveAttribute('href', '/you/details');
    });

    it('then nudges to choose a password, if there is none', async () => {
        await renderWithProviders(<ConfirmEmailNote me={{ ...sam, has_password: false }} />);

        expect(await screen.findByRole('link', { name: 'Choose a password' })).toHaveAttribute('href', '/you/details');
        expect(screen.queryByText('Confirm your email')).not.toBeInTheDocument();
    });

    it('is gone once the email is confirmed', async () => {
        await renderWithProviders(<ConfirmEmailNote me={sam} />);

        expect(screen.queryByText('Confirm your email')).not.toBeInTheDocument();
    });
});

describe('Your details', () => {
    it('asks for a new email to be confirmed before it takes over', async () => {
        const calls = fakeApi(() => json(200, { data: { ...sam, pending_email: 'sam.t@example.com' } }));

        await renderWithProviders(<YourDetailsView me={sam} />);
        await userEvent.type(await screen.findByLabelText('New email'), 'sam.t@example.com');
        await userEvent.click(screen.getByRole('button', { name: 'Change email' }));

        await waitFor(() => expect(sent(calls, 'PUT', '/me/email')?.body).toEqual({ email: 'sam.t@example.com' }));
    });

    it('shows a waiting change with a way to cancel it', async () => {
        const calls = fakeApi(() => json(200, { data: sam }));

        await renderWithProviders(<YourDetailsView me={{ ...sam, pending_email: 'sam.t@example.com' }} />);
        expect(await screen.findByText(/confirm with the link we sent there/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(sent(calls, 'DELETE', '/me/email/pending')).toBeDefined());
    });

    it('changes the password after the current one, saying what was wrong', async () => {
        fakeApi(() => json(422, { message: 'Invalid', errors: { current_password: ["That isn't your current password."] } }));

        await renderWithProviders(<YourDetailsView me={sam} />);
        await userEvent.type(await screen.findByLabelText('Current password'), 'nope');
        await userEvent.type(screen.getByLabelText(/^New password/), 'a new password');
        await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

        expect(await screen.findByText("That isn't your current password.")).toBeInTheDocument();
    });

    it('chooses a password without a current one after joining with an invite', async () => {
        const calls = fakeApi(() => json(200, { data: { ...sam, has_password: true } }));

        await renderWithProviders(<YourDetailsView me={{ ...sam, has_password: false }} />);
        expect(await screen.findByText('Choose a password')).toBeInTheDocument();
        expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
        await userEvent.type(screen.getByLabelText(/^Password/), 'a new password');
        await userEvent.click(screen.getByRole('button', { name: 'Save password' }));

        await waitFor(() => expect(sent(calls, 'PUT', '/me/password')?.body).toEqual({ password: 'a new password' }));
    });
});

describe('Invite someone', () => {
    it('shows a QR code for the link and shares the same link', async () => {
        const share = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, share });
        const invite = { url: 'https://backstage.test/join?invite=abc', expires_at: new Date(Date.now() + 3 * 3_600_000).toISOString() };

        await renderWithProviders(<InviteView invite={invite} />);
        await waitFor(() => expect(screen.getByRole('img', { name: 'QR code for your invite link' }).querySelector('svg')).not.toBeNull());
        await userEvent.click(screen.getByRole('button', { name: 'Share link' }));

        expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: invite.url }));
        expect(screen.getByText(/Works for the next (2|3) hours, for anyone you show the link to/)).toBeInTheDocument();
    });

    it('says how long the link has left in hours, then minutes', () => {
        const now = Date.parse('2027-01-15T21:30:00Z');

        expect(timeLeft('2027-01-16T04:00:00Z', now)).toBe('for the next 6 hours');
        expect(timeLeft('2027-01-15T22:45:00Z', now)).toBe('for the next hour');
        expect(timeLeft('2027-01-15T22:10:00Z', now)).toBe('for the next 40 minutes');
    });
});
