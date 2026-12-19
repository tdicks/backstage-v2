import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { isValidationError } from '@/lib/api/client';
import { AuthField } from './AuthField';
import { useRegister, type Me } from './queries';

type Field = 'name' | 'email' | 'password';

type JoinFormProps = {
    onJoined: (me: Me) => void;
    /** A member's invite code from the QR or link, and who it's from once known. */
    invite?: string;
    inviterName?: string;
    /** The invite has run out: carry on joining without it. */
    onDropInvite?: () => void;
};

/** Join Backstage: a name, an email and a password. With an invite it's just a name and an email, and you're straight in. */
export function JoinForm({ onJoined, invite, inviterName, onDropInvite }: JoinFormProps) {
    const register = useRegister();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const inviteError = isValidationError(register.error) ? register.error.body.errors.invite?.[0] : undefined;
    const fieldError = (field: Field): string | undefined => (isValidationError(register.error) ? register.error.body.errors[field]?.[0] : undefined);
    const emailError = fieldError('email');
    const otherError = register.error && !isValidationError(register.error) ? "Couldn't join. Check your signal and try again." : undefined;

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        register.mutate(invite ? { name, email, invite } : { name, email, password }, { onSuccess: (me) => onJoined(me) });
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {invite && inviterName ? (
                <p className="rounded-[4px] bg-you-soft px-3 py-2 text-sm font-semibold text-you-ink">✓ {inviterName} invited you</p>
            ) : null}
            {inviteError ? (
                <p role="alert" className="text-sm text-problem-ink">
                    {inviteError}{' '}
                    {onDropInvite ? (
                        <button type="button" onClick={onDropInvite} className="font-semibold underline">
                            Join without it
                        </button>
                    ) : null}
                </p>
            ) : null}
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
            {invite ? null : (
                <AuthField
                    label="Password"
                    hint="at least 8 characters"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    error={fieldError('password')}
                    onChange={setPassword}
                />
            )}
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
