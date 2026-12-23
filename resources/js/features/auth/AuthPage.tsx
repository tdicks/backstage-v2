import type { ReactNode } from 'react';
import { filledButton } from '@/components/buttons';

/** The logged-out card on the steel desk: the name, a paper card, and a line under it. */
export function AuthPage({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
    return (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
            <h1 className="text-title">Backstage</h1>
            <div className="paper flex flex-col gap-4 rounded-[4px] p-4">{children}</div>
            {footer ? <p className="text-center text-body text-desk-muted">{footer}</p> : null}
        </main>
    );
}

export const deskLink = 'font-semibold text-desk-action underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-desk-ink';

export const paperLink = 'font-semibold text-you-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink';

/** The filled amber button, as on every other page. */
export const primaryButton = filledButton;

export const quietButton =
    'inline-flex min-h-11 items-center justify-center rounded-[4px] border-[1.5px] border-line px-4 text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-45';

export function CardTitle({ children }: { children: ReactNode }) {
    return <h2 className="text-heading">{children}</h2>;
}

export function Said({ children }: { children: ReactNode }) {
    return <p className="text-body text-muted">{children}</p>;
}
