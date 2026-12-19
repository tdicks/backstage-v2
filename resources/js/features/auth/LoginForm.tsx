import { useId, useState, type FormEvent } from 'react';
import { isValidationError } from '@/lib/api/client';
import { useLogin } from './queries';

type LoginFormProps = {
    onLoggedIn: () => void;
};

type FieldProps = {
    label: string;
    type: 'email' | 'password';
    autoComplete: string;
    value: string;
    error?: string;
    onChange: (value: string) => void;
};

function Field({ label, type, autoComplete, value, error, onChange }: FieldProps) {
    const id = useId();
    const errorId = `${id}-error`;

    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-semibold">
                {label}
            </label>
            <input
                id={id}
                type={type}
                autoComplete={autoComplete}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className="min-h-11 rounded-lg border border-line bg-white/70 px-3 text-base"
            />
            {error && (
                <span id={errorId} className="text-sm text-problem-ink">
                    {error}
                </span>
            )}
        </div>
    );
}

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
            <Field label="Email" type="email" autoComplete="email" value={email} error={fieldError('email')} onChange={setEmail} />
            <Field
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
