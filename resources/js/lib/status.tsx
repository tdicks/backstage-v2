/**
 * Where a jam or a set stands, as a small coloured dot and a word or two (agreed 2026-12-22). One
 * helper, so the jam's header, Home's next jam card and a set's page can't drift apart. The dot
 * colours are mid tones that read the same on the steel blue desk and on paper (2026-12-23).
 */
export type Status = { label: string; dot: string; isLive?: boolean };

const dots = {
    open: 'bg-amber-400',
    live: 'bg-emerald-500',
    quiet: 'bg-slate-400',
} as const;

export function jamStatus(jam: { status: string; is_taking_names: boolean }): Status {
    if (jam.status === 'in_session') {
        return { label: 'On now', dot: dots.live, isLive: true };
    }

    if (jam.status === 'finished') {
        return { label: 'Finished', dot: dots.quiet };
    }

    return jam.is_taking_names ? { label: 'Sign-ups open', dot: dots.open } : { label: 'Sign-ups closed', dot: dots.quiet };
}

/**
 * A set on its own page: planned, or how its jam stands, with sign-ups closed when either the jam
 * or the set itself has closed them.
 */
export function setStatus(set: { is_planned: boolean; is_taking_names: boolean }, jam: { status: string; is_taking_names: boolean } | null): Status {
    if (set.is_planned || jam === null) {
        return { label: 'Planned', dot: dots.quiet };
    }

    return jamStatus({ status: jam.status, is_taking_names: jam.is_taking_names && set.is_taking_names });
}

/** The dot and its words, beside a title. */
export function StatusDot({ status, className }: { status: Status; className?: string }) {
    return (
        <span className={['inline-flex items-center gap-1.5 text-xs font-semibold', className].filter(Boolean).join(' ')}>
            <span className={`size-2 flex-none rounded-full ${status.dot}`} aria-hidden="true" />
            {status.label}
        </span>
    );
}
