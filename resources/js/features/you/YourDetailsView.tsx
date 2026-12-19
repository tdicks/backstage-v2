import { useState, type FormEvent, type ReactNode } from 'react';
import { AuthField } from '@/features/auth/AuthField';
import { paperLink, primaryButton, quietButton } from '@/features/auth/AuthPage';
import { fieldError, otherProblem } from '@/features/auth/problems';
import type { Me } from '@/features/auth/queries';
import { useCancelEmailChange, useUpdateEmail, useUpdateName, useUpdatePassword } from './account';

function Problem({ error }: { error: unknown }) {
    const problem = otherProblem(error);

    return problem ? (
        <p role="alert" className="text-sm text-problem-ink">
            {problem}
        </p>
    ) : null;
}

function Saved({ children }: { children: ReactNode }) {
    return (
        <p role="status" className="text-sm font-semibold text-others-ink">
            {children}
        </p>
    );
}

function NameForm({ me }: { me: Me }) {
    const [name, setName] = useState(me.name);
    const update = useUpdateName();

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        update.mutate(name);
    };

    return (
        <form onSubmit={save} noValidate className="flex flex-col gap-3">
            <AuthField
                label="Your name"
                hint="as it shows on the sheet"
                type="text"
                autoComplete="name"
                value={name}
                error={fieldError(update.error, 'name')}
                onChange={setName}
            />
            <Problem error={update.error} />
            <div className="flex items-center gap-3">
                <button type="submit" disabled={update.isPending || name.trim() === me.name} className={primaryButton}>
                    Save name
                </button>
                {update.isSuccess && name.trim() === me.name ? <Saved>Saved</Saved> : null}
            </div>
        </form>
    );
}

function EmailForm({ me, notice }: { me: Me; notice?: ReactNode }) {
    const [email, setEmail] = useState('');
    const update = useUpdateEmail();
    const cancel = useCancelEmailChange();

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        update.mutate(email, { onSuccess: () => setEmail('') });
    };

    return (
        <form onSubmit={save} noValidate className="flex flex-col gap-3">
            <p className="text-sm">
                <span className="font-semibold">Email</span> <span className="text-muted">· {me.email}</span>
            </p>
            {notice}
            {me.pending_email ? (
                <p className="text-sm text-muted">
                    Changing to <b className="text-ink">{me.pending_email}</b>: confirm with the link we sent there. Until then you log in with {me.email}.{' '}
                    <button type="button" onClick={() => cancel.mutate()} className={paperLink}>
                        Cancel
                    </button>
                </p>
            ) : null}
            <AuthField label="New email" type="email" autoComplete="email" value={email} error={fieldError(update.error, 'email')} onChange={setEmail} />
            <Problem error={update.error} />
            <div>
                <button type="submit" disabled={update.isPending || email.trim() === ''} className={quietButton}>
                    Change email
                </button>
            </div>
        </form>
    );
}

/** Change your password, or choose one if you joined with an invite and haven't yet. */
function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
    const [current, setCurrent] = useState('');
    const [password, setPassword] = useState('');
    const update = useUpdatePassword();

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        update.mutate(hasPassword ? { current_password: current, password } : { password }, {
            onSuccess: () => {
                setCurrent('');
                setPassword('');
            },
        });
    };

    return (
        <form onSubmit={save} noValidate className="flex flex-col gap-3">
            <h3 className="font-display text-lg font-bold">{hasPassword ? 'Change password' : 'Choose a password'}</h3>
            {hasPassword ? (
                <AuthField
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    value={current}
                    error={fieldError(update.error, 'current_password')}
                    onChange={setCurrent}
                />
            ) : (
                <p className="text-sm text-muted">So you can log in on another phone or computer.</p>
            )}
            <AuthField
                label={hasPassword ? 'New password' : 'Password'}
                hint="at least 8 characters"
                type="password"
                autoComplete="new-password"
                value={password}
                error={fieldError(update.error, 'password')}
                onChange={setPassword}
            />
            <Problem error={update.error} />
            <div className="flex items-center gap-3">
                <button type="submit" disabled={update.isPending} className={quietButton}>
                    {hasPassword ? 'Change password' : 'Save password'}
                </button>
                {update.isSuccess ? <Saved>Password saved. Your other devices are logged out.</Saved> : null}
            </div>
        </form>
    );
}

/** You › Your details: name, email (a new one waits for its link) and password. */
export function YourDetailsView({ me, emailNotice }: { me: Me; emailNotice?: ReactNode }) {
    return (
        <div className="paper flex flex-col gap-5 rounded-[4px] p-5">
            <h2 className="font-display text-xl font-bold">Your details</h2>
            <NameForm me={me} />
            <div className="border-t border-rule" />
            <EmailForm me={me} notice={emailNotice} />
            <div className="border-t border-rule" />
            <PasswordForm hasPassword={me.has_password} />
        </div>
    );
}
