import { Fragment } from 'react';
import { cn } from '@/lib/cn';

/** `isAfterRule`: a thin line before the pill, between two kinds (your parts, then the rest). */
export type FilterPill<T extends string> = { value: T; label: string; count?: number; isAfterRule?: boolean };

/**
 * Filters on the desk as pills, the same on Sets and on a jam (agreed 2026-12-24): the chosen one
 * filled with paper, the rest outlined, each with its count in a bubble. They scroll sideways on a
 * narrow phone.
 */
export function FilterPills<T extends string>({
    label,
    pills,
    value,
    onChange,
}: {
    label: string;
    pills: FilterPill<T>[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <div className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={label}>
            {pills.map((pill) => (
                <Fragment key={pill.value}>
                    {pill.isAfterRule ? <span className="my-2 w-px flex-none bg-desk-muted/35" aria-hidden="true" /> : null}
                    <button
                        type="button"
                        role="tab"
                        aria-selected={value === pill.value}
                        onClick={() => onChange(pill.value)}
                        className={cn(
                            'inline-flex min-h-11 flex-none items-center gap-2 rounded-full border px-4 text-body font-semibold focus-visible:outline-2 focus-visible:outline-desk-ink',
                            value === pill.value ? 'border-surface bg-surface text-ink' : 'border-desk-muted/45 text-desk-ink',
                        )}
                    >
                        {pill.label}
                        {pill.count !== undefined ? (
                            <span className={cn('rounded-full px-2 text-tag', value === pill.value ? 'bg-rule' : 'bg-desk-action/25')}>
                                <span className="sr-only">, </span>
                                {pill.count}
                            </span>
                        ) : null}
                    </button>
                </Fragment>
            ))}
        </div>
    );
}
