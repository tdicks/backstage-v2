import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { LoginForm } from './LoginForm';

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('LoginForm', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    });

    it('logs in and reports success', async () => {
        document.cookie = 'XSRF-TOKEN=token-123';
        const fetchMock = vi.fn(async (_request: Request) =>
            jsonResponse(200, { data: { id: 1, name: 'Alex', email: 'alex@example.com', is_guest: false } }),
        );
        vi.stubGlobal('fetch', fetchMock);
        const onLoggedIn = vi.fn();

        await renderWithProviders(<LoginForm onLoggedIn={onLoggedIn} />);
        await userEvent.type(await screen.findByLabelText('Email'), 'alex@example.com');
        await userEvent.type(screen.getByLabelText('Password'), 'secret');
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

        await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
        const request = fetchMock.mock.calls[0]?.[0];
        expect(request?.url).toMatch(/\/api\/v1\/login$/);
        expect(request?.headers.get('X-XSRF-TOKEN')).toBe('token-123');
    });

    it('shows the server message next to the field', async () => {
        document.cookie = 'XSRF-TOKEN=token-123';
        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                jsonResponse(422, {
                    message: "That email and password don't match.",
                    errors: { email: ["That email and password don't match."] },
                }),
            ),
        );

        await renderWithProviders(<LoginForm onLoggedIn={vi.fn()} />);
        await userEvent.type(await screen.findByLabelText('Email'), 'alex@example.com');
        await userEvent.type(screen.getByLabelText('Password'), 'wrong');
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

        expect(await screen.findByText("That email and password don't match.")).toBeInTheDocument();
        expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    });
});
