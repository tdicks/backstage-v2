import { createFileRoute, Link } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useState, type FormEvent } from 'react';
import { AuthField } from '@/features/auth/AuthField';
import { AuthPage, CardTitle, Said, deskLink, paperLink, primaryButton } from '@/features/auth/AuthPage';
import { fieldError, otherProblem } from '@/features/auth/problems';
import { useForgotPassword } from '@/features/auth/queries';

type ForgotSearch = { email?: string };

export const Route = createFileRoute('/forgot-password')({
    validateSearch: (search: Record<string, unknown>): ForgotSearch => (typeof search.email === 'string' ? { email: search.email } : {}),
    component: ForgotPasswordPage,
});

/**
 * "Email me a link to log in", for a forgotten password or someone who joined with an invite and never chose one.
 * Then "Check your email", which reads the same whether or not there's an account.
 */
function ForgotPasswordPage() {
    useTitle('Forgot password');
    const { email: typed } = Route.useSearch();
    const [email, setEmail] = useState(typed ?? '');
    const [sentTo, setSentTo] = useState<string | null>(null);
    const forgot = useForgotPassword();

    const send = (event?: FormEvent<HTMLFormElement>) => {
        event?.preventDefault();
        forgot.mutate(email, { onSuccess: () => setSentTo(email.trim()) });
    };

    return (
        <AuthPage
            footer={
                <Link to="/login" className={deskLink}>
                    Back to log in
                </Link>
            }
        >
            {sentTo === null ? (
                <form onSubmit={send} noValidate className="flex flex-col gap-4">
                    <div>
                        <CardTitle>Email me a link to log in</CardTitle>
                        <Said>For a forgotten password, or if you never chose one. You’ll choose a password on the way in.</Said>
                    </div>
                    <AuthField label="Email" type="email" autoComplete="email" value={email} error={fieldError(forgot.error, 'email')} onChange={setEmail} />
                    {otherProblem(forgot.error) ? (
                        <p role="alert" className="text-body text-problem-ink">
                            {otherProblem(forgot.error)}
                        </p>
                    ) : null}
                    <button type="submit" disabled={forgot.isPending} className={primaryButton}>
                        {forgot.isPending ? 'Sending…' : 'Send the link'}
                    </button>
                </form>
            ) : (
                <>
                    <CardTitle>Check your email</CardTitle>
                    <Said>
                        If <b className="text-ink">{sentTo}</b> has a Backstage account, a link to log in is on its way. It works once, for an hour.
                    </Said>
                    <Said>
                        Nothing there? Check spam, or{' '}
                        <button type="button" onClick={() => send()} disabled={forgot.isPending} className={paperLink}>
                            send it again
                        </button>
                        .
                    </Said>
                    {otherProblem(forgot.error) ? (
                        <p role="alert" className="text-body text-problem-ink">
                            {otherProblem(forgot.error)}
                        </p>
                    ) : null}
                </>
            )}
        </AuthPage>
    );
}
