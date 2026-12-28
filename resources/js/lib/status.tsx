import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Status, tags and counts (agreed 2026-12-23, mock-up https://claude.ai/artifact/MGaS3TvvnnMbsFv6NVojnJ).
 * Status: where a jam or a set stands, as a small coloured dot and a word or two, one per title.
 * Green is on now, amber open or coming up, grey settled. The dot colours are mid tones that read
 * the same on the steel blue desk and on paper. A tag is a filled box for a fact worth noticing; a
 * count is the amber circle for what waits on your answer.
 */
export type Status = { label: string; dot: string; isLive?: boolean };

export const dots = {
    open: 'bg-amber-400',
    live: 'bg-on-air',
    quiet: 'bg-slate-400',
} as const;

/** A set that has stopped taking names while its jam still is. */
export const signUpsClosed: Status = { label: 'Sign-ups closed', dot: dots.quiet };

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
export function setStatus(
    set: { is_planned: boolean; is_taking_names: boolean; is_looking_for_performers?: boolean },
    jam: { status: string; is_taking_names: boolean } | null,
): Status {
    if (set.is_planned || jam === null) {
        // Pinned up for everyone (agreed 2026-12-26): the same dot as sign-ups open.
        return set.is_looking_for_performers ? { label: 'Looking for performers', dot: dots.open } : { label: 'Planned', dot: dots.quiet };
    }

    return jamStatus({ status: jam.status, is_taking_names: jam.is_taking_names && set.is_taking_names });
}

/** The dot and its words, beside a title. */
export function StatusDot({ status, className }: { status: Status; className?: string }) {
    return (
        <span className={cn('inline-flex items-center gap-1.5 text-tag whitespace-nowrap', className)}>
            <span className={`size-2 flex-none rounded-full ${status.dot}`} aria-hidden="true" />
            {status.label}
        </span>
    );
}

export type TagTone = 'you' | 'go' | 'done' | 'problem' | 'hint';

const tagTones: Record<TagTone, string> = {
    you: 'bg-you-soft text-you-ink',
    go: 'bg-action-soft text-action-ink',
    done: 'bg-others-soft text-others-ink',
    problem: 'bg-problem-soft text-problem-ink',
    hint: 'bg-hint-soft text-hint-ink',
};

/**
 * A fact or a number worth noticing, in a filled box: blue about you, amber still to fill, green done
 * or present, red only a problem, purple Backstage's own. Never outlined: an outline is a button.
 */
export function Tag({ tone, children, className }: { tone: TagTone; children: ReactNode; className?: string }) {
    return (
        <span className={cn('inline-flex h-6 shrink-0 items-center rounded-[3px] px-2 text-tag whitespace-nowrap', tagTones[tone], className)}>{children}</span>
    );
}

/** How many things wait for your answer: the amber circle, as on the Home tab. Only on Requests. */
export function Count({ count, label }: { count: number; label: string }) {
    return (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-action px-1.5 text-tag text-white">
            <span aria-hidden="true">{count}</span>
            <span className="sr-only">{label}</span>
        </span>
    );
}

/**
 * A status as the first fact under a name (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/27d75UusnerEmuzeMrKwnT): the dot sits in an icon's 16px space, drawn
 * 10px across so it weighs about what a Fact's outline icon does, with the words in body size.
 */
export function StatusFact({ status, className }: { status: Status; className?: string }) {
    return (
        <span className={cn('mt-1 flex items-center gap-2 text-body first:mt-0', className)}>
            <span className="grid size-4 flex-none place-items-center" aria-hidden="true">
                <span className={`size-2.5 rounded-full ${status.dot}`} />
            </span>
            <span className="min-w-0">{status.label}</span>
        </span>
    );
}
