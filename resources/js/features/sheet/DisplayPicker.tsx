import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/cn';
import { displaysQueryOptions } from './queries';

const chip =
    'inline-flex min-h-11 items-center rounded-full border px-3.5 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/**
 * The displays as one-tap chips, like venues (agreed 2026-12-26). Tapping the chosen one again
 * leaves the jam without a display. Displays are added in the back office.
 */
export function DisplayPicker({ labelId, displayId, onChange }: { labelId: string; displayId: number | null; onChange: (displayId: number | null) => void }) {
    const { data: displays, isPending } = useQuery(displaysQueryOptions());

    if (!isPending && (displays ?? []).length === 0) {
        return <p className="text-body text-muted">No displays yet. Add one in the back office, under Displays.</p>;
    }

    return (
        <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
            {(displays ?? []).map((display) => (
                <button
                    key={display.id}
                    type="button"
                    aria-pressed={display.id === displayId}
                    onClick={() => onChange(display.id === displayId ? null : display.id)}
                    className={cn(chip, display.id === displayId ? 'border-you-ink bg-you-soft text-you-ink' : 'border-line bg-surface text-ink')}
                >
                    {display.name}
                </button>
            ))}
        </div>
    );
}
