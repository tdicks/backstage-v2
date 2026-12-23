import { cn } from '@/lib/cn';

/**
 * On or off in one tap (agreed 2026-12-23): a sliding switch, green when on, with no word on it so it
 * can't pass for a Save button. The tap target is the full 44px height. Used for every on/off
 * setting, so it works the same everywhere.
 */
export function Switch({ isOn, label, onToggle, className }: { isOn: boolean; label: string; onToggle: () => void; className?: string }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={isOn}
            aria-label={label}
            onClick={onToggle}
            className={cn(
                'inline-flex min-h-11 min-w-13 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ink',
                className,
            )}
        >
            <span className={cn('relative h-7 w-[46px] rounded-full transition-colors motion-reduce:transition-none', isOn ? 'bg-others' : 'bg-muted/40')}>
                <span
                    className={cn(
                        'absolute top-[3px] size-[22px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-[left] motion-reduce:transition-none',
                        isOn ? 'left-[21px]' : 'left-[3px]',
                    )}
                />
            </span>
        </button>
    );
}
