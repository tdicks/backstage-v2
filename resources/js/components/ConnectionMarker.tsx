import { CloudArrowUpIcon, SignalSlashIcon } from '@heroicons/react/20/solid';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useConnectionState } from '@/lib/offline/connection';

/** Quick saves finish before this, so the marker doesn't flicker on good signal. */
export const SAVING_DELAY_MS = 700;

const messages = {
    saving: 'Saving…',
    offline: 'Offline',
    'offline-with-changes': "Offline, will save when you're back",
} as const;

/**
 * A quiet marker for poor signal. Shows nothing while things are saving quickly;
 * says "Saving…" when a save is slow, and "Offline" when there's no signal.
 * Floating (on phones, where there's no header) it shows as a chip over the page.
 */
export function ConnectionMarker({ floating = false }: { floating?: boolean }) {
    const state = useConnectionState();
    const [slowSave, setSlowSave] = useState(false);

    useEffect(() => {
        if (state !== 'saving') {
            setSlowSave(false);

            return;
        }

        const timer = window.setTimeout(() => setSlowSave(true), SAVING_DELAY_MS);

        return () => window.clearTimeout(timer);
    }, [state]);

    const message = state === 'idle' || (state === 'saving' && !slowSave) ? null : messages[state];
    const Icon = state === 'saving' ? CloudArrowUpIcon : SignalSlashIcon;

    return (
        <div role="status" aria-live="polite" className={cn('text-detail', !floating && 'min-h-5')}>
            {message ? (
                <span
                    className={cn(
                        'inline-flex items-center gap-1 font-medium',
                        state === 'saving' ? 'text-muted' : 'text-action-ink',
                        floating && 'rounded-full bg-surface px-3 py-1 font-semibold shadow-(--note-shadow)',
                    )}
                >
                    <Icon className="size-4" aria-hidden="true" />
                    {message}
                </span>
            ) : null}
        </div>
    );
}
