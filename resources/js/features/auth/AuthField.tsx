import { useId, useState, type ReactNode } from 'react';

type AuthFieldProps = {
    label: string;
    /** A few quiet words after the label, e.g. "at least 8 characters". */
    hint?: string;
    type: 'text' | 'email' | 'password';
    autoComplete: string;
    value: string;
    error?: ReactNode;
    onChange: (value: string) => void;
};

/** A labelled field on the login and join cards. Passwords get "Show" to check what was typed. */
export function AuthField({ label, hint, type, autoComplete, value, error, onChange }: AuthFieldProps) {
    const id = useId();
    const errorId = `${id}-error`;
    const [isShown, setIsShown] = useState(false);
    const isPassword = type === 'password';

    return (
        <div className="flex flex-col gap-2">
            <label htmlFor={id} className="text-body font-semibold">
                {label}
                {hint ? <span className="font-normal text-muted"> {hint}</span> : null}
            </label>
            <div className="relative">
                <input
                    id={id}
                    type={isPassword && isShown ? 'text' : type}
                    autoComplete={autoComplete}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className="min-h-11 w-full rounded-[3px] border border-line bg-white/70 px-3 text-input aria-invalid:border-[1.5px] aria-invalid:border-problem-ink"
                    style={isPassword ? { paddingRight: '4.5rem' } : undefined}
                />
                {isPassword ? (
                    <button
                        type="button"
                        onClick={() => setIsShown((shown) => !shown)}
                        aria-pressed={isShown}
                        aria-label={isShown ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 min-w-16 px-3 text-body font-semibold text-you-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                    >
                        {isShown ? 'Hide' : 'Show'}
                    </button>
                ) : null}
            </div>
            {error ? (
                <span id={errorId} className="text-body text-problem-ink">
                    {error}
                </span>
            ) : null}
        </div>
    );
}
