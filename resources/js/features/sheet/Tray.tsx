import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** What the tray's point aims at: the tapped note, the song's ⌄, or a button marked `data-tray-opener` beside the tray. */
type TrayPoint = 'note' | 'song' | 'opener';

/** Where the tray's point sits, or null when there's nothing open to aim at. */
function pointFor(tray: HTMLElement, at: TrayPoint): number | null {
    const row = tray.closest('li');
    const target =
        (at === 'opener'
            ? (tray.parentElement?.querySelector<HTMLElement>('[data-tray-opener][aria-expanded="true"]') ??
              row?.querySelector<HTMLElement>('[data-tray-opener][aria-expanded="true"]'))
            : null) ??
        (at === 'note' ? row?.querySelector<HTMLElement>('[data-note][aria-expanded="true"]') : null) ??
        row?.querySelector<HTMLElement>('[aria-expanded="true"] [data-song-toggle]') ??
        null;

    if (target === null) {
        return null;
    }

    const trayBox = tray.getBoundingClientRect();
    const targetBox = target.getBoundingClientRect();
    const middle = targetBox.left + targetBox.width / 2 - trayBox.left;

    return Math.min(Math.max(middle, 16), trayBox.width - 16);
}

/**
 * The choices that open under a note you tapped (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/5kEekwFc3BrMBLpZ4R691S): a tinted tray with a point aiming at the note,
 * the question in bold at the top. A decision puts the button pair in it (`TrayPair`); a list puts rows.
 * It never looks like a note, so its choices can't pass for parts.
 */
export function Tray({
    label,
    heading,
    children,
    className,
    pointAt = 'note',
}: {
    label: string;
    /** What shows in place of `label`, e.g. with the name as a link to their card. `label` still names the group. */
    heading?: ReactNode;
    children: ReactNode;
    className?: string;
    pointAt?: TrayPoint;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [point, setPoint] = useState<number | null>(null);

    useLayoutEffect(() => {
        const tray = ref.current;

        if (tray === null) {
            return;
        }

        const place = () => setPoint(pointFor(tray, pointAt));
        place();
        window.addEventListener('resize', place);

        return () => window.removeEventListener('resize', place);
    }, [pointAt]);

    return (
        <div ref={ref} role="group" aria-label={label} className={cn('line-open relative mt-3 rounded-lg bg-page px-4 pt-3 pb-1 text-ink', className)}>
            {point !== null ? (
                <span aria-hidden="true" className="absolute -top-1.5 size-3.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-page" style={{ left: point }} />
            ) : null}
            <p className="relative text-body font-bold">{heading ?? label}</p>
            {children}
        </div>
    );
}

/** A decision's two answers at the right: the plain word first, then the one filled button. */
export function TrayPair({ children }: { children: ReactNode }) {
    return <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 py-2">{children}</div>;
}

export type RowTone = 'plain' | 'you' | 'go' | 'others' | 'problem';

const markTones: Record<RowTone, string> = {
    plain: 'bg-line text-ink',
    you: 'bg-you-soft text-you-ink',
    go: 'bg-action-soft text-action-ink',
    others: 'bg-others-soft text-others-ink',
    problem: 'bg-problem-soft text-problem-ink',
};

/** The rows of a list tray, with a line between each. */
export function TrayRows({ label, children, className }: { label?: string; children: ReactNode; className?: string | null }) {
    return (
        <ul aria-label={label} className={cn('mt-1 divide-y divide-line', className)}>
            {children}
        </ul>
    );
}

/**
 * One choice in a list tray: a round mark (an initial, + or −), the words, a grey line under them,
 * and at the right a tag or ›. 48px tall. Removing is `problem`: red words, last in the list.
 */
export function TrayRow({
    mark,
    title,
    detail,
    tone = 'plain',
    trailing,
    onClick,
    label,
    isExpanded,
    isDim = false,
    isDisabled = false,
    below,
}: {
    mark: ReactNode;
    title: ReactNode;
    detail?: ReactNode;
    tone?: RowTone;
    trailing?: ReactNode;
    onClick: () => void;
    label?: string;
    isExpanded?: boolean;
    isDim?: boolean;
    isDisabled?: boolean;
    /** Under the row once it's chosen, e.g. its button pair. */
    below?: ReactNode;
}) {
    const detailId = useId();

    return (
        <li className={cn(isDim && !isExpanded && 'opacity-60')}>
            <button
                type="button"
                // Named by the title; the grey line under it is its description.
                aria-label={label ?? (typeof title === 'string' ? title : undefined)}
                aria-describedby={detail ? detailId : undefined}
                aria-expanded={isExpanded}
                disabled={isDisabled}
                onClick={onClick}
                className="flex min-h-12 w-full items-center gap-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-default"
            >
                <span aria-hidden="true" className={cn('grid size-7 flex-none place-items-center rounded-full text-tag font-bold', markTones[tone])}>
                    {mark}
                </span>
                <span className="min-w-0 flex-1">
                    <span className={cn('block text-body font-semibold', tone === 'problem' && 'text-problem-ink', tone === 'you' && 'text-you-ink')}>
                        {title}
                    </span>
                    {detail ? (
                        <span id={detailId} className="block text-detail text-muted">
                            {detail}
                        </span>
                    ) : null}
                </span>
                {trailing}
            </button>
            {below}
        </li>
    );
}

/** The › at the end of a row that opens more in the same tray. */
export function RowMore() {
    return <ChevronRightIcon aria-hidden="true" className="size-5 flex-none text-muted" />;
}
