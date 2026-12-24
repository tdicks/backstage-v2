import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { RowSign, RowWords, rowTap } from './Row';
import { Switch } from './Switch';

/** A text box inside an open option row. */
export const fieldClass =
    'block w-full rounded-[3px] border border-line bg-white/70 px-3 py-2 text-input text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-you-ink';
/**
 * For a date or time box: on iPhone these keep a native look and a width of their own, so the time
 * box ran past the card's edge. Plain, shrinkable, and left-aligned like the other fields.
 */
export const dateTimeClass = 'min-w-0 appearance-none [&::-webkit-date-and-time-value]:text-left';
/** Its label, small and muted above it. */
export const labelClass = 'mt-2 mb-1 block text-detail font-semibold text-muted';

/**
 * A row under a set's or a jam's cog (calmer style, agreed 2026-12-23): how things are now in a word
 * or two, a quiet detail under it, and ⌄ to unfold what changes it.
 */
export function OptionRow({
    label,
    detail,
    isOpen,
    onClick,
    children,
}: {
    label: string;
    detail?: string;
    isOpen?: boolean;
    onClick: () => void;
    children?: ReactNode;
}) {
    return (
        <div>
            <button type="button" aria-expanded={children === undefined ? undefined : isOpen} onClick={onClick} className={rowTap}>
                <RowWords title={label} detail={detail} isCut />
                <RowSign kind="open" isOpen={isOpen} />
            </button>
            {isOpen && children ? <div className="pb-2">{children}</div> : null}
        </div>
    );
}

/** On or off in one tap: a sliding switch, green when on, with no word on it so it can't pass for Save (agreed 2026-12-23). */
export function SwitchRow({ label, detail, isOn, onToggle }: { label: string; detail: string; isOn: boolean; onToggle: () => void }) {
    return (
        <div className="flex min-h-12 items-center gap-3 py-2.5">
            <RowWords title={label} detail={detail} />
            <Switch isOn={isOn} label={label} onToggle={onToggle} className="-my-2" />
        </div>
    );
}

/** Cancel, then Save filled, at the right of an open row's form. Save waits for a change. */
export function SavePair({ canSave, onCancel, className }: { canSave: boolean; onCancel: () => void; className?: string }) {
    return (
        <div className={cn('mt-3 flex items-center justify-end gap-4', className)}>
            <button type="button" onClick={onCancel} className="min-h-11 px-1 text-body font-semibold focus-visible:outline-2 focus-visible:outline-ink">
                Cancel
            </button>
            <button
                type="submit"
                disabled={!canSave}
                className="inline-flex min-h-11 items-center rounded-[4px] bg-action px-4 text-body font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-muted/30 disabled:text-ink/45"
            >
                Save
            </button>
        </div>
    );
}
