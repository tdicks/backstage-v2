import { CloudArrowUpIcon, SignalSlashIcon } from '@heroicons/react/20/solid';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useConnectionState } from '@/lib/offline/connection';

/** Quick saves finish before this, so the marker doesn't flicker on good signal. */
export const SAVING_DELAY_MS = 700;

/** A save still going after this says the signal is slow (agreed 2026-12-29). */
export const STILL_SAVING_MS = 10_000;

const messages = {
    saving: 'Saving…',
    'still-saving': 'Still saving · slow signal',
    offline: 'Offline',
    'offline-with-changes': "Offline, will save when you're back",
} as const;

/**
 * A quiet marker for poor signal. Shows nothing while things are saving quickly;
 * says "Saving…" when a save is slow, "Still saving · slow signal" when it's very slow, and
 * "Offline" when there's no signal.
 * Floating (on phones, where there's no header) it shows as a chip over the page.
 */
export function ConnectionMarker({ floating = false }: { floating?: boolean }) {
    const state = useConnectionState();
    const [slowSave, setSlowSave] = useState<'quick' | 'slow' | 'very-slow'>('quick');

    useEffect(() => {
        if (state !== 'saving') {
            setSlowSave('quick');

            return;
        }

        const slow = window.setTimeout(() => setSlowSave('slow'), SAVING_DELAY_MS);
        const verySlow = window.setTimeout(() => setSlowSave('very-slow'), STILL_SAVING_MS);

        return () => {
            window.clearTimeout(slow);
            window.clearTimeout(verySlow);
        };
    }, [state]);

    const message =
        state === 'idle' || (state === 'saving' && slowSave === 'quick')
            ? null
            : state === 'saving' && slowSave === 'very-slow'
              ? messages['still-saving']
              : messages[state];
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
