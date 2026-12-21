import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { otherProblem } from '@/features/auth/problems';
import type { Me } from '@/features/auth/queries';
import { useResendConfirmation } from './account';

const noteButton =
    'inline-flex min-h-10 items-center rounded-[3px] border-[1.5px] border-action-ink/45 px-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-ink';

/** "Days left" for someone who joined with an invite. */
function deadline(confirmBy: string | null): string {
    if (confirmBy === null) {
        return '';
    }

    const days = Math.ceil((new Date(confirmBy).getTime() - Date.now()) / 86_400_000);

    return days > 1 ? ` Confirm any time in the next ${days} days.` : ' Confirm your email today to keep using Backstage.';
}

/** After joining with an invite and confirming: a password means logging in anywhere without an emailed link. */
function ChoosePasswordNote() {
    return (
        <section aria-label="Choose a password" className="rounded-[4px] bg-action-soft px-4 py-3 text-sm text-action-ink">
            <h2 className="text-base font-bold">Choose a password</h2>
            <p>So you can log in on another phone or computer.</p>
            <div className="mt-2">
                <Link to="/you/details" className={noteButton}>
                    Choose a password
                </Link>
            </div>
        </section>
    );
}

/**
 * The yellow nudge on Home and You until the email is confirmed, then until a password is chosen (for someone who
 * joined with an invite). One at a time, and never in the way of the sheet.
 */
export function ConfirmEmailNote({ me }: { me: Me }) {
    const resend = useResendConfirmation();
    const [sent, setSent] = useState(false);

    if (me.email_confirmed) {
        return me.has_password ? null : <ChoosePasswordNote />;
    }

    return (
        <section aria-label="Confirm your email" className="rounded-[4px] bg-action-soft px-4 py-3 text-sm text-action-ink">
            <h2 className="text-base font-bold">Confirm your email</h2>
            <p>
                We sent a link to {me.email}.{deadline(me.confirm_by)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(undefined, { onSuccess: () => setSent(true) })}
                    className={noteButton}
                >
                    {sent ? 'Sent again' : 'Send again'}
                </button>
                <Link to="/you/details" className={noteButton}>
                    Change email
                </Link>
                {resend.error ? <span role="alert">{otherProblem(resend.error)}</span> : null}
            </div>
        </section>
    );
}
