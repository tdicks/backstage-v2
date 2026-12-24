import { Tag } from '@/lib/status';

/**
 * "3 open parts" on a set in amber, however many: red only ever means a problem, and a set with
 * gaps isn't one (agreed 2026-12-23). "Full" in green once nothing is.
 */
export function FreeParts({ free, total, className }: { free: number; total: number; className?: string }) {
    return (
        <Tag tone={free === 0 ? 'done' : 'go'} className={className}>
            <span aria-hidden="true">{free === 0 ? 'Full' : free === 1 ? '1 open part' : `${free} open parts`}</span>
            <span className="sr-only">{free === 0 ? 'Every part taken' : `${free} of ${total} parts free`}</span>
        </Tag>
    );
}
