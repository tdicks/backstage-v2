import { cn } from '@/lib/cn';

export type FreeTone = 'many' | 'some' | 'few';

/**
 * How urgent a set's gaps are: half or more of its parts free is red, a quarter or more is amber,
 * fewer (or none) is green (agreed 2026-12-20).
 */
export function freeTone(free: number, total: number): FreeTone {
    if (total > 0 && free / total >= 0.5) {
        return 'many';
    }

    return total > 0 && free / total >= 0.25 ? 'some' : 'few';
}

const tones: Record<FreeTone, string> = {
    many: 'bg-problem-soft text-problem-ink',
    some: 'bg-action-soft text-action-ink',
    few: 'bg-others-soft text-others-ink',
};

/** "5 free" beside a set's name, coloured by how much is still to be taken; "Full" once nothing is. */
export function FreeParts({ free, total, className }: { free: number; total: number; className?: string }) {
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center rounded-[3px] px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
                tones[freeTone(free, total)],
                className,
            )}
        >
            <span aria-hidden="true">{free === 0 ? 'Full' : `${free} free`}</span>
            <span className="sr-only">{free === 0 ? 'Every part taken' : `${free} of ${total} parts free`}</span>
        </span>
    );
}
