import { CheckIcon, ExclamationTriangleIcon, LockClosedIcon, MusicalNoteIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/cn';

export type Status = 'taking-names' | 'not-taking-names' | 'played' | 'on-now' | 'up-next' | 'session-closed' | 'needs-you' | 'problem';

const badgeStyles = cva('inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', {
    variants: {
        status: {
            'taking-names': 'border-transparent bg-action-soft text-action-ink',
            'not-taking-names': 'border-line bg-page text-muted',
            played: 'border-transparent bg-others-soft text-others-ink',
            'on-now': 'border-transparent bg-live text-live-ink',
            'up-next': 'border-transparent bg-others-soft text-others-ink',
            'session-closed': 'border-line bg-page text-muted',
            'needs-you': 'border-transparent bg-action text-white',
            problem: 'border-transparent bg-problem-soft text-problem-ink',
        },
    },
});

const defaults: Record<Status, { label: string; Icon?: ComponentType<SVGProps<SVGSVGElement>> }> = {
    'taking-names': { label: 'Taking names' },
    'not-taking-names': { label: 'Not taking names', Icon: LockClosedIcon },
    played: { label: 'Played', Icon: CheckIcon },
    'on-now': { label: 'On now' },
    'up-next': { label: 'Up next', Icon: MusicalNoteIcon },
    'session-closed': { label: 'Session closed', Icon: LockClosedIcon },
    'needs-you': { label: 'Needs you' },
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
 * "Needs you" is for headers and Home, not inside the sheet, so it doesn't compete with slots.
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
