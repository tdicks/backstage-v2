import { useState, type FormEvent } from 'react';
import { isValidationError } from '@/lib/api/client';
import { AuthField } from './AuthField';
import { useLogin } from './queries';

type LoginFormProps = {
    onLoggedIn: () => void;
};

export function LoginForm({ onLoggedIn }: LoginFormProps) {
    const login = useLogin();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const fieldError = (field: 'email' | 'password'): string | undefined =>
        isValidationError(login.error) ? login.error.body.errors[field]?.[0] : undefined;

    const otherError =
        login.error && !isValidationError(login.error) ? "Couldn't log in. Check your signal and try again." : undefined;

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        login.mutate({ email, password, remember: true }, { onSuccess: onLoggedIn });
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <AuthField label="Email" type="email" autoComplete="email" value={email} error={fieldError('email')} onChange={setEmail} />
            <AuthField
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                error={fieldError('password')}
                onChange={setPassword}
            />
            {otherError && (
                <p role="alert" className="text-sm text-problem-ink">
                    {otherError}
                </p>
            )}
            <button
                type="submit"
                disabled={login.isPending}
                className="min-h-12 rounded-lg bg-ink font-bold text-surface disabled:opacity-60"
            >
                {login.isPending ? 'Logging in…' : 'Log in'}
            </button>
        </form>
    );
}
