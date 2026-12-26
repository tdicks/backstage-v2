import type { ReactNode } from 'react';
import { filledButton } from '@/components/buttons';
import { cn } from '@/lib/cn';

/**
 * The look of everything at the top right of a page (agreed 2026-12-26, mock-up
 * https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV): amber on the desk, no box and no shadow,
 * 44px tall. A sign only (+), a sign and a word (Edit), or the live control (● Live).
 */
export const cornerAction =
    'inline-flex min-h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-[4px] px-2 text-body font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink';

/** Pressed: a mode that's on, such as editing someone else's set ("Done"). */
const pressedAction = cn(filledButton, 'min-h-9 flex-none gap-1.5 px-3');

/** A corner control: a sign, a word, or both. With no word, `label` names it for screen readers. */
export function CornerAction({
    label,
    sign,
    word,
    isPressed,
    onClick,
    className,
}: {
    label?: string;
    sign?: ReactNode;
    word?: string;
    isPressed?: boolean;
    onClick: () => void;
    className?: string;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={isPressed}
            onClick={onClick}
            className={cn(isPressed ? pressedAction : cornerAction, word === undefined && 'px-0', className)}
        >
            {sign}
            {word}
        </button>
    );
}
