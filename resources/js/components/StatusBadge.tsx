import { CheckIcon, ExclamationTriangleIcon, LockClosedIcon, MusicalNoteIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/cn';

export type Status = 'taking-names' | 'not-taking-names' | 'played' | 'on-now' | 'up-next' | 'finished' | 'needs-you' | 'problem';

const badgeStyles = cva('inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', {
    variants: {
        status: {
            'taking-names': 'border-action-quiet bg-transparent text-action-ink',
            'not-taking-names': 'border-muted/60 bg-transparent text-muted',
            played: 'border-transparent bg-others-soft text-others-ink',
            'on-now': 'border-transparent bg-live text-live-ink',
            'up-next': 'border-transparent bg-others-soft text-others-ink',
            finished: 'border-muted/60 bg-transparent text-muted',
            'needs-you': 'border-transparent bg-action text-white',
            problem: 'border-transparent bg-problem-soft text-problem-ink',
        },
    },
});

const defaults: Record<Status, { label: string; Icon?: ComponentType<SVGProps<SVGSVGElement>> }> = {
    'taking-names': { label: 'Sign-ups open' },
    'not-taking-names': { label: 'Sign-ups closed', Icon: LockClosedIcon },
    played: { label: 'Played', Icon: CheckIcon },
    'on-now': { label: 'On now' },
    'up-next': { label: 'Up next', Icon: MusicalNoteIcon },
    finished: { label: 'Finished', Icon: CheckIcon },
    'needs-you': { label: 'Requests' },
    problem: { label: 'Problem', Icon: ExclamationTriangleIcon },
};

export type StatusBadgeProps = {
    status: Status;
    /** Overrides the default words, e.g. "2 gaps for you" or "1 can't work". */
    label?: string;
    className?: string;
};

/**
 * The state of a set or jam in words. One per header, plus a second only for a problem.
 * "Requests" (the count of what needs your answer) is for headers and Home, not inside the sheet, so it doesn't compete with slots.
 */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
    const { label: defaultLabel, Icon } = defaults[status];

    return (
        <span className={cn(badgeStyles({ status }), className)}>
            {status === 'on-now' ? <span className="size-1.5 rounded-full bg-live-soft motion-safe:animate-pulse" aria-hidden="true" /> : null}
            {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
            {label ?? defaultLabel}
        </span>
    );
}
