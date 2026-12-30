import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useState, type FormEvent } from 'react';
import { AuthField } from '@/features/auth/AuthField';
import { AuthPage, CardTitle, Said, deskLink, paperLink, primaryButton } from '@/features/auth/AuthPage';
import { fieldError, otherProblem } from '@/features/auth/problems';
import { meQueryOptions, useLogout, type Me } from '@/features/auth/queries';
import { useResendConfirmation, useUpdateEmail } from '@/features/you/account';
import { ApiError } from '@/lib/api/client';

type ConfirmSearch = { link?: 'expired' };

export const Route = createFileRoute('/confirm-email')({
    validateSearch: (search: Record<string, unknown>): ConfirmSearch => (search.link === 'expired' ? { link: 'expired' } : {}),
    beforeLoad: async ({ context }) => {
        let me: Me;

        try {
            me = await context.queryClient.ensureQueryData(meQueryOptions());
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                throw redirect({ to: '/login' });
            }

            throw error;
        }

        if (!me.locked) {
            throw redirect({ to: '/' });
        }
    },
    component: ConfirmEmailPage,
});

/**
 * All an account can see until its email is confirmed: send the link again, fix the address, or
 * log out. Joined with an invite, it's the same once the two weeks are up.
 */
function ConfirmEmailPage() {
    useTitle('Confirm your email');
    const { link } = Route.useSearch();
    const { data: me } = useQuery(meQueryOptions());
    const navigate = useNavigate();
    const resend = useResendConfirmation();
    const updateEmail = useUpdateEmail();
    const logout = useLogout();
    const [sent, setSent] = useState(false);
    const [isChanging, setIsChanging] = useState(false);
    const [email, setEmail] = useState('');

    if (!me) {
        return null;
    }

    const wasInvited = me.invited;

    const change = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        updateEmail.mutate(email, {
            onSuccess: () => {
                setIsChanging(false);
                setSent(true);
            },
        });
    };

    return (
        <AuthPage
            footer={
                <button type="button" onClick={() => logout.mutate(undefined, { onSuccess: () => void navigate({ to: '/login' }) })} className={deskLink}>
                    Log out
                </button>
            }
        >
            <p aria-hidden="true" className="text-title leading-none">
                ✉️
            </p>
            <CardTitle>{wasInvited ? 'Confirm your email to carry on' : 'Check your email to finish joining'}</CardTitle>
            {link === 'expired' ? <p className="text-body font-semibold text-problem-ink">That link has run out. Send yourself a new one.</p> : null}
            <Said>
                {wasInvited ? 'It’s been two weeks since you joined. Tap the link we sent to ' : 'We sent a link to '}
                <b className="text-ink">{me.email}</b>
                {wasInvited ? ' and you’re back in.' : '. Tap the link and you’re in.'}
            </Said>
            <button
                type="button"
                disabled={resend.isPending}
                onClick={() => resend.mutate(undefined, { onSuccess: () => setSent(true) })}
                className={primaryButton}
            >
                {sent ? 'Sent. Check your email' : 'Send the link again'}
            </button>
            {otherProblem(resend.error) ? (
                <p role="alert" className="text-body text-problem-ink">
                    {otherProblem(resend.error)}
                </p>
            ) : null}
            <div className="border-t border-rule pt-3">
                {isChanging ? (
                    <form onSubmit={change} noValidate className="flex flex-col gap-3">
                        <AuthField
                            label="Your email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            error={fieldError(updateEmail.error, 'email')}
                            onChange={setEmail}
                        />
                        {otherProblem(updateEmail.error) ? (
                            <p role="alert" className="text-body text-problem-ink">
                                {otherProblem(updateEmail.error)}
                            </p>
                        ) : null}
                        <button type="submit" disabled={updateEmail.isPending} className={primaryButton}>
                            Send the link there
                        </button>
                    </form>
                ) : (
                    <Said>
                        Wrong address?{' '}
                        <button type="button" onClick={() => setIsChanging(true)} className={paperLink}>
                            Change it
                        </button>
                    </Said>
                )}
            </div>
        </AuthPage>
    );
}
