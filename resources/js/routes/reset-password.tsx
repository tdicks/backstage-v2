import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useState, type FormEvent } from 'react';
import { AuthField } from '@/features/auth/AuthField';
import { AuthPage, CardTitle, Said, deskLink, primaryButton } from '@/features/auth/AuthPage';
import { fieldError, otherProblem } from '@/features/auth/problems';
import { useResetPassword } from '@/features/auth/queries';

type ResetSearch = { token?: string; email?: string };

export const Route = createFileRoute('/reset-password')({
    validateSearch: (search: Record<string, unknown>): ResetSearch => ({
        token: typeof search.token === 'string' ? search.token : undefined,
        email: typeof search.email === 'string' ? search.email : undefined,
    }),
    component: ResetPasswordPage,
});

/** "Choose a password" from the emailed log-in link. Saving logs in and opens Home. */
function ResetPasswordPage() {
    useTitle('Reset password');
    const { token, email } = Route.useSearch();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const reset = useResetPassword();
    const ranOut = token === undefined || email === undefined || fieldError(reset.error, 'token') !== undefined;

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (token && email) {
            reset.mutate({ token, email, password }, { onSuccess: () => void navigate({ to: '/', search: { password: 'changed' } }) });
        }
    };

    return (
        <AuthPage
            footer={
                <Link to="/login" className={deskLink}>
                    Back to log in
                </Link>
            }
        >
            {ranOut ? (
                <>
                    <CardTitle>That link has run out</CardTitle>
                    <Said>Log-in links work once, for an hour. Send yourself a new one.</Said>
                    <Link to="/forgot-password" search={email ? { email } : {}} className={`${primaryButton} grid place-items-center`}>
                        Send a new link
                    </Link>
                </>
            ) : (
                <form onSubmit={save} noValidate className="flex flex-col gap-4">
                    <div>
                        <CardTitle>Choose a password</CardTitle>
                        <Said>For {email}</Said>
                    </div>
                    <AuthField
                        label="Password"
                        hint="at least 8 characters"
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        error={fieldError(reset.error, 'password')}
                        onChange={setPassword}
                    />
                    {otherProblem(reset.error) ? (
                        <p role="alert" className="text-body text-problem-ink">
                            {otherProblem(reset.error)}
                        </p>
                    ) : null}
                    <button type="submit" disabled={reset.isPending} className={primaryButton}>
                        {reset.isPending ? 'Saving…' : 'Save and log in'}
                    </button>
                </form>
            )}
        </AuthPage>
    );
}
