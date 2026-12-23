import { cn } from '@/lib/cn';
import { listInWords } from '@/lib/words';

/** "★ Featuring Soul corner and Big band night" on a jam's card, when the host has featured sets (agreed 2026-12-21). */
export function Featuring({ sets, className }: { sets: readonly string[]; className?: string }) {
    if (sets.length === 0) {
        return null;
    }

    return (
        <p className={cn('text-body', className)}>
            <span aria-hidden="true" className="text-feature">
                ★
            </span>{' '}
            Featuring {listInWords([...sets])}
        </p>
    );
}
