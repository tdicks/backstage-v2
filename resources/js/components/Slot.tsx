import { CheckIcon, ClockIcon, ExclamationTriangleIcon, LockClosedIcon, PlusIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * - free: nobody's name is down
 * - you / someone: whose name is down
 * - asked: the set's owner asked someone, who hasn't answered yet; the slot is held
 * - asked-you: you've been asked (name = who asked) and can answer
 * - not-taking-names / cant-work: as labelled
 */
export type SlotState = 'free' | 'you' | 'someone' | 'asked' | 'asked-you' | 'not-taking-names' | 'cant-work';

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
                asked: 'border-dashed border-others bg-transparent text-others-ink',
                'asked-you': 'border-2 border-action bg-action-soft px-[11px] py-[5px] text-action-ink',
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
    asked: ClockIcon,
    'not-taking-names': LockClosedIcon,
    'cant-work': ExclamationTriangleIcon,
};

export type SlotAnswer = 'in' | 'not-this-time';

export type SlotProps = {
    /** The part this slot is for, e.g. "Guitar". */
    part: string;
    state: SlotState;
    /**
     * Whose name it is: the person down for "someone" and "cant-work", the person asked for
     * "asked", and the person who asked for "asked-you".
     */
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
    /** Only for "asked-you": shows "I'm in" and "Not this time". */
    onAnswer?: (answer: SlotAnswer) => void;
    className?: string;
};

/** The words shown in the slot. Colour is never the only signal. */
export function slotText({ state, name }: Pick<SlotProps, 'state' | 'name'>): string {
    switch (state) {
        case 'free':
            return 'Free';
        case 'you':
            return 'You';
        case 'asked':
            return `Asked ${name ?? 'someone'}`;
        case 'asked-you':
            return `${name ?? 'Someone'} asked you`;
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
export function Slot({ part, state, name, problem, highlight, isNew = false, actionLabel, onPress, onAnswer, className }: SlotProps) {
    const Icon = icons[state];
    const text = slotText({ state, name });
    const highlighted = state === 'free' && highlight !== undefined;
    const reason = highlighted ? highlightWords[highlight] : undefined;
    const description = [part, text, problem, reason].filter(Boolean).join(', ');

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

    if (state === 'asked-you' && onAnswer) {
        return (
            <div role="group" aria-label={description} className={cn(slotStyles({ state, highlighted: false, interactive: false }), className)}>
                {body}
                <span className="mt-1.5 flex gap-1.5">
                    <button
                        type="button"
                        onClick={() => onAnswer('in')}
                        className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-action px-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <CheckIcon className="size-4" aria-hidden="true" />
                        I'm in
                    </button>
                    <button
                        type="button"
                        onClick={() => onAnswer('not-this-time')}
                        className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        Not this time
                    </button>
                </span>
            </div>
        );
    }

    if (onPress !== undefined) {
        return (
            <button
                type="button"
                onClick={onPress}
                aria-label={actionLabel ? [actionLabel, reason].filter(Boolean).join(', ') : description}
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
