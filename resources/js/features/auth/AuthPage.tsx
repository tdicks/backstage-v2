import type { ReactNode } from 'react';

/** The logged-out card on the steel desk: the name, a paper card, and a line under it. */
export function AuthPage({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
    return (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
            <h1 className="font-display text-3xl font-bold">Backstage</h1>
            <div className="paper flex flex-col gap-4 rounded-[4px] p-5">{children}</div>
            {footer ? <p className="text-center text-sm text-desk-muted">{footer}</p> : null}
        </main>
    );
}

export const deskLink = 'font-semibold text-desk-action underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-desk-ink';

export const paperLink = 'font-semibold text-you-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink';

export const primaryButton = 'min-h-12 rounded-lg bg-ink px-4 font-bold text-surface disabled:opacity-60';

export const quietButton = 'min-h-12 rounded-lg border-[1.5px] border-line px-4 font-semibold text-ink disabled:opacity-60';

export function CardTitle({ children }: { children: ReactNode }) {
    return <h2 className="font-display text-xl font-bold">{children}</h2>;
}

export function Said({ children }: { children: ReactNode }) {
    return <p className="text-sm text-muted">{children}</p>;
}
