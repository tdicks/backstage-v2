import { CheckIcon, ClockIcon, ExclamationTriangleIcon, PlusIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import { useRef, type ComponentType, type SVGProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * - free: nobody's name is down
 * - you / someone: whose name is down
 * - asked: the set's owner asked someone, who hasn't answered yet; the slot is held
 * - asked-you: you've been asked (name = who asked) and can answer
 * - asked-for: someone asked for your part (name = who's asking) and you can answer
 * - not-taking-names: a dash (the set's header says it's closed)
 * - cant-work: as labelled
 */
export type SlotState = 'free' | 'you' | 'someone' | 'asked' | 'asked-you' | 'asked-for' | 'not-taking-names' | 'cant-work';

const slotStyles = cva(
    'relative flex min-h-11 min-w-0 flex-col justify-center rounded-[3px] border-[1.5px] border-transparent px-2 py-1.5 sm:px-3 text-left leading-tight transition-[background-color,border-color,color,transform] duration-200 ease-out motion-reduce:transition-none',
    {
        variants: {
            state: {
                free: 'border-dashed border-action-quiet bg-transparent font-medium text-action-ink',
                you: 'note bg-you-soft text-you-ink',
                someone: 'note bg-others-soft text-others-ink',
                asked: 'border-dashed border-others bg-transparent text-others-ink',
                'asked-you': 'note bg-action-soft text-action-ink',
                'asked-for': 'note bg-action-soft text-action-ink',
                'not-taking-names': 'border-dashed border-rule bg-transparent text-muted opacity-80',
                'cant-work': 'note bg-problem-soft text-problem-ink',
            },
            interactive: {
                true: 'cursor-pointer active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                false: '',
            },
        },
    },
);

const icons: Partial<Record<SlotState, ComponentType<SVGProps<SVGSVGElement>>>> = {
    free: PlusIcon,
    you: CheckIcon,
    asked: ClockIcon,
    'cant-work': ExclamationTriangleIcon,
};

export type SlotAnswer = 'in' | 'not-this-time';

/** One answer on an "asked-for" note, e.g. "Let Sam have it" (primary) or "Keep it". */
export type SlotChoice = { label: string; onPress: () => void; isPrimary?: boolean };

export type SlotProps = {
    /** The part this slot is for, e.g. "Guitar". Someone on several parts has a note for each. */
    part: string;
    /** The part's short name ("Lead Gtr"), shown instead when set. Screen readers still hear `part`. */
    shortPart?: string | null;
    /** Someone else just changed this note: a brief tint (see .note-changed in app.css). */
    isChanged?: boolean;
    state: SlotState;
    /**
     * Whose name it is: the person down for "someone" and "cant-work", the person asked for
     * "asked", and the person who asked for "asked-you".
     */
    name?: string;
    /** Why the slot can't work, e.g. "Not going". */
    problem?: string;
    /** A small amber word under the name, e.g. "Not here yet" on the night. */
    note?: string;
    /** Who might play it (agreed 2026-12-21): "2 interested" in quiet grey, or "You're interested" in your blue. */
    interest?: string;
    isYourInterest?: boolean;
    /** The inline line this note opened (e.g. "Take your name off") is showing. */
    isOpen?: boolean;
    /** Shows the small "new since you last looked" dot. */
    isNew?: boolean;
    /** What tapping does, in natural words, e.g. "Sign up for guitar". Without it the slot is read-only. */
    actionLabel?: string;
    onPress?: () => void;
    /** As the press starts (before it lands), so what the press opens can start loading. */
    onPressStart?: () => void;
    /** Only for "asked-you": shows "I'm in" and "Not this time". */
    onAnswer?: (answer: SlotAnswer) => void;
    /** Only for "asked-for": one button per person asking, then "Keep it". */
    choices?: readonly SlotChoice[];
    /** Shows a small clock: someone's asked for this part and hasn't heard back. */
    isWaiting?: boolean;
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
        case 'asked-for':
            return `${name ?? 'Someone'} asked for this`;
        case 'not-taking-names':
            return 'Closed';
        case 'someone':
        case 'cant-work':
            return name ?? 'Someone';
    }
}

/**
 * One place on a song for one part. The same component everywhere a slot appears:
 * the sheet, the feed, My sets and the live view.
 */
export function Slot({ part, shortPart, isChanged = false, state, name, problem, note, interest, isYourInterest = false, isOpen, isNew = false, actionLabel, onPress, onPressStart, onAnswer, choices, isWaiting = false, className: extraClassName }: SlotProps) {
    const className = cn(isChanged ? 'note-changed' : null, extraClassName);
    // The tick pops in when the note becomes yours, not when the page opens with it already yours.
    const firstState = useRef(state);
    const Icon = icons[state];
    const text = slotText({ state, name });
    const description = [part, text, problem, note, interest, isWaiting ? 'waiting on an answer to swap' : null].filter(Boolean).join(', ');

    const body = (
        <>
            {/* A long part name hyphenates rather than spilling into the next note on a phone. */}
            <span lang="en" className="text-tag leading-tight tracking-wide wrap-break-word hyphens-auto uppercase">
                {shortPart ? (
                    <>
                        <span aria-hidden="true">{shortPart}</span>
                        <span className="sr-only">{part}</span>
                    </>
                ) : (
                    part
                )}
            </span>
            <span className={cn('flex items-center gap-1 text-body leading-tight', state === 'free' ? null : 'font-semibold')}>
                {Icon ? <Icon className={cn('size-4 shrink-0', state === 'you' && firstState.current !== 'you' ? 'tick-pop' : null)} aria-hidden="true" /> : null}
                {state === 'not-taking-names' ? (
                    // The set's header already says it's closed, so a closed gap is just a dash.
                    <span>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{text}</span>
                    </span>
                ) : (
                    <span className="truncate">{text}</span>
                )}
            </span>
            {problem ? <span className="text-tag leading-tight font-normal">{problem}</span> : null}
            {note ? <span className="text-tag leading-tight text-action-ink">{note}</span> : null}
            {interest ? (
                <span className={cn('text-tag leading-tight', isYourInterest ? 'font-semibold text-you-ink' : 'font-normal text-muted')}>{interest}</span>
            ) : null}
            {isWaiting ? (
                <span
                    className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-action text-white ring-2 ring-surface"
                    aria-hidden="true"
                >
                    <ClockIcon className="size-3.5" />
                </span>
            ) : null}
            {isNew ? (
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-you ring-2 ring-surface" aria-hidden="true" />
            ) : null}
        </>
    );

    if (state === 'asked-you' && onAnswer) {
        return (
            <div role="group" aria-label={description} className={cn(slotStyles({ state, interactive: false }), 'col-span-full', className)}>
                {body}
                <span className="mt-2 flex gap-2">
                    <button
                        type="button"
                        onClick={() => onAnswer('in')}
                        className="inline-flex min-h-11 items-center gap-1 rounded-[3px] bg-action px-3 text-body font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <CheckIcon className="size-4" aria-hidden="true" />
                        I'm in
                    </button>
                    <button
                        type="button"
                        onClick={() => onAnswer('not-this-time')}
                        className="inline-flex min-h-11 items-center rounded-[3px] border border-line bg-surface px-3 text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        Not this time
                    </button>
                </span>
            </div>
        );
    }

    if (state === 'asked-for' && choices) {
        return (
            <div role="group" aria-label={description} className={cn(slotStyles({ state, interactive: false }), 'col-span-full', className)}>
                {body}
                <span className="mt-2 flex flex-wrap gap-2">
                    {choices.map((choice) => (
                        <button
                            key={choice.label}
                            type="button"
                            onClick={choice.onPress}
                            className={cn(
                                'inline-flex min-h-11 items-center rounded-[3px] px-3 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                choice.isPrimary ? 'bg-action text-white' : 'border border-line bg-surface text-ink',
                            )}
                        >
                            {choice.label}
                        </button>
                    ))}
                </span>
            </div>
        );
    }

    if (onPress !== undefined) {
        return (
            <button
                type="button"
                onClick={onPress}
                onPointerDown={onPressStart}
                aria-label={actionLabel ? [actionLabel, note, interest, isWaiting ? 'waiting on an answer to swap' : null].filter(Boolean).join(', ') : description}
                aria-expanded={isOpen}
                data-note=""
                title={isNew ? 'New since you last looked' : undefined}
                className={cn(slotStyles({ state, interactive: true }), isOpen ? 'outline-2 outline-offset-2 outline-you-ink' : null, className)}
            >
                {body}
            </button>
        );
    }

    return (
        <div role="group" aria-label={isNew ? `${description} (new)` : description} className={cn(slotStyles({ state, interactive: false }), className)}>
            {body}
        </div>
    );
}
