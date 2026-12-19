import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { isValidationError } from '@/lib/api/client';
import { AuthField } from './AuthField';
import { useRegister, type Me } from './queries';

type Field = 'name' | 'email' | 'password';

/** Join Backstage: a name, an email and a password, and you're in. */
export function JoinForm({ onJoined }: { onJoined: (me: Me) => void }) {
    const register = useRegister();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const fieldError = (field: Field): string | undefined => (isValidationError(register.error) ? register.error.body.errors[field]?.[0] : undefined);
    const emailError = fieldError('email');
    const otherError = register.error && !isValidationError(register.error) ? "Couldn't join. Check your signal and try again." : undefined;

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        register.mutate({ name, email, password }, { onSuccess: (me) => onJoined(me) });
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div>
                <h2 className="font-display text-xl font-bold">Join Backstage</h2>
                <p className="text-sm text-muted">For signing up to play at jams.</p>
            </div>
            <AuthField
                label="Your name"
                hint="as people at the jam know you"
                type="text"
                autoComplete="name"
                value={name}
                error={fieldError('name')}
                onChange={setName}
            />
            <AuthField
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                error={
                    emailError?.startsWith("There's already an account") ? (
                        <>
                            {emailError}{' '}
                            <Link to="/login" className="font-semibold underline">
                                Log in instead
                            </Link>
                        </>
                    ) : (
                        emailError
                    )
                }
                onChange={setEmail}
            />
            <AuthField
                label="Password"
                hint="at least 8 characters"
                type="password"
                autoComplete="new-password"
                value={password}
                error={fieldError('password')}
                onChange={setPassword}
            />
            {otherError ? (
                <p role="alert" className="text-sm text-problem-ink">
                    {otherError}
                </p>
            ) : null}
            <button type="submit" disabled={register.isPending} className="min-h-12 rounded-lg bg-ink font-bold text-surface disabled:opacity-60">
                {register.isPending ? 'Joining…' : 'Join'}
            </button>
        </form>
    );
}
