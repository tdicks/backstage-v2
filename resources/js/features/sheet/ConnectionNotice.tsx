import { useEffect, useRef, useState } from 'react';
import { clockTime } from '@/lib/dates';
import { useConnection } from '@/lib/realtime/echo';

/** How long without a connection before saying so, so a blip at the bar goes unnoticed. */
export const NO_CONNECTION_AFTER_MS = 10_000;
/** How long "Connected again" shows. */
export const CONNECTED_AGAIN_MS = 3_000;

/**
 * On the sheet only (agreed 2026-12-21): "No connection · last updated 9:41" once the phone has been
 * without a connection for a while, then "Connected again" for a moment. Says "connection", not
 * "live": people know whether their phone has signal. Nothing before the first connection, so a
 * server without live updates never looks like a phone without signal.
 */
export function ConnectionNotice({ updatedAt }: { updatedAt: number }) {
    const connection = useConnection();
    // Retrying flips between connecting and lost; only connected or not matters here.
    const isConnected = connection === 'connected';
    const isSetUp = connection !== 'none';
    const [state, setState] = useState<'quiet' | 'lost' | 'back'>('quiet');
    const hasConnected = useRef(false);
    const wasLost = useRef(false);

    useEffect(() => {
        if (isConnected) {
            hasConnected.current = true;

            if (!wasLost.current) {
                setState('quiet');

                return;
            }

            wasLost.current = false;
            setState('back');
            const timer = window.setTimeout(() => setState('quiet'), CONNECTED_AGAIN_MS);

            return () => window.clearTimeout(timer);
        }

        if (!isSetUp || !hasConnected.current) {
            return;
        }

        const timer = window.setTimeout(() => {
            wasLost.current = true;
            setState('lost');
        }, NO_CONNECTION_AFTER_MS);

        return () => window.clearTimeout(timer);
    }, [isConnected, isSetUp]);

    if (state === 'quiet') {
        return null;
    }

    return (
        <p role="status" className="-mb-2 flex justify-end">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-desk-ink/14 px-3 py-1 text-xs font-semibold text-desk-ink">
                <span aria-hidden="true">{state === 'lost' ? '○' : '●'}</span>
                {state === 'lost' ? `No connection · last updated ${clockTime(new Date(updatedAt).toISOString())}` : 'Connected again'}
            </span>
        </p>
    );
}
