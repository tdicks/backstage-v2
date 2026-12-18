import { CheckIcon, ExclamationTriangleIcon, LockClosedIcon, PlusIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/cn';

export type SlotState = 'free' | 'you' | 'someone' | 'not-taking-names' | 'cant-work';

/**
 * Why a free slot stands out for this person. Highlighting is the exception: most gaps stay calm.
 * Decided by the server; the SPA never works it out.
 */
export type SlotHighlight = 'your-part' | 'your-set';

const highlightWords: Record<SlotHighlight, string> = {
    'your-part': 'one of your parts',
    'your-set': 'a gap in your set',
};

const slotStyles = cva(
    'relative flex min-h-11 min-w-28 flex-col justify-center rounded-lg border px-3 py-1.5 text-left leading-tight',
    {
        variants: {
            state: {
                free: 'border-dashed border-action-quiet bg-transparent font-medium text-action-ink',
                you: 'border-you bg-you-soft text-you-ink',
                someone: 'border-others bg-others-soft text-others-ink',
                'not-taking-names': 'border-line bg-page text-muted',
                'cant-work': 'border-problem bg-problem-soft text-problem-ink',
            },
            highlighted: {
                true: 'border-2 border-solid border-action bg-action-soft px-[11px] py-[5px] font-bold shadow-[0_1px_0_var(--color-action-quiet)]',
                false: '',
            },
            interactive: {
                true: 'cursor-pointer transition-transform active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                false: '',
            },
        },
    },
);

const icons: Partial<Record<SlotState, ComponentType<SVGProps<SVGSVGElement>>>> = {
    free: PlusIcon,
    you: CheckIcon,
    'not-taking-names': LockClosedIcon,
    'cant-work': ExclamationTriangleIcon,
};

export type SlotProps = {
    /** The part this slot is for, e.g. "Guitar". */
    part: string;
    state: SlotState;
    /** Whose name is down. Needed for "someone" and "cant-work". */
    name?: string;
    /** Why the slot can't work, e.g. "Not coming". */
    problem?: string;
    /** Only for free slots: makes this gap stand out for the person looking. */
    highlight?: SlotHighlight;
    /** Shows the small "new since you last looked" dot. */
    isNew?: boolean;
    /** What tapping does, in natural words, e.g. "Sign up for guitar". Without it the slot is read-only. */
    actionLabel?: string;
    onPress?: () => void;
    className?: string;
};

/** The words shown in the slot. Colour is never the only signal. */
export function slotText({ state, name }: Pick<SlotProps, 'state' | 'name'>): string {
    switch (state) {
        case 'free':
            return 'Free';
        case 'you':
            return 'You';
        case 'not-taking-names':
            return 'Not taking names';
        case 'someone':
        case 'cant-work':
            return name ?? 'Someone';
    }
}

/**
 * One place on a song for one part. The same component everywhere a slot appears:
 * the sheet, the feed, My sets and the live view.
 */
export function Slot({ part, state, name, problem, highlight, isNew = false, actionLabel, onPress, className }: SlotProps) {
    const Icon = icons[state];
    const text = slotText({ state, name });
    const interactive = onPress !== undefined;
    const highlighted = state === 'free' && highlight !== undefined;
    const description = [part, text, problem, highlighted ? highlightWords[highlight] : undefined].filter(Boolean).join(', ');

    const body = (
        <>
            <span className="text-[0.7rem] font-semibold tracking-wide uppercase opacity-80">{part}</span>
            <span className={cn('flex items-center gap-1 text-sm', state === 'free' ? null : 'font-semibold')}>
                {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
                <span className="truncate">{text}</span>
            </span>
            {problem ? <span className="text-xs">{problem}</span> : null}
            {isNew ? (
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-you ring-2 ring-surface" aria-hidden="true" />
            ) : null}
        </>
    );

    if (interactive) {
        return (
            <button
                type="button"
                onClick={onPress}
                aria-label={actionLabel ? [actionLabel, highlighted ? highlightWords[highlight] : undefined].filter(Boolean).join(', ') : description}
                title={isNew ? 'New since you last looked' : undefined}
                className={cn(slotStyles({ state, highlighted, interactive: true }), className)}
            >
                {body}
            </button>
        );
    }

    return (
        <div role="group" aria-label={isNew ? `${description} (new)` : description} className={cn(slotStyles({ state, highlighted, interactive: false }), className)}>
            {body}
        </div>
    );
}
