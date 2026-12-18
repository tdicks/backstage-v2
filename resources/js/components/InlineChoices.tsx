import { XMarkIcon } from '@heroicons/react/20/solid';
import { useEffect, useRef } from 'react';

export type InlineChoice = {
    /** What the button says, e.g. "Bass". */
    label: string;
    /** The whole action for screen readers, e.g. "Take your name off bass on Valerie". */
    accessibleLabel?: string;
    onPick: () => void;
};

export type InlineChoicesProps = {
    /** What the choices do, e.g. "Take your name off". */
    prompt: string;
    choices: InlineChoice[];
    onClose: () => void;
};

/**
 * A line of choices that opens under the note you tapped: the pencil-and-eraser way to pick
 * between a few actions, instead of a pop-up. Escape or the cross closes it.
 */
export function InlineChoices({ prompt, choices, onClose }: InlineChoicesProps) {
    const firstChoiceRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        firstChoiceRef.current?.focus();
    }, []);

    return (
        <div
            role="group"
            aria-label={prompt}
            className="flex flex-wrap items-center gap-1.5 text-sm"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    onClose();
                }
            }}
        >
            <span className="mr-1 text-muted">{prompt}</span>
            {choices.map((choice, index) => (
                <button
                    key={choice.label}
                    ref={index === 0 ? firstChoiceRef : undefined}
                    type="button"
                    aria-label={choice.accessibleLabel}
                    onClick={choice.onPick}
                    className="min-h-11 rounded-[3px] border border-line bg-surface px-3 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    {choice.label}
                </button>
            ))}
            <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="inline-flex size-11 items-center justify-center rounded-[3px] text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                <XMarkIcon className="size-5" aria-hidden="true" />
            </button>
        </div>
    );
}
