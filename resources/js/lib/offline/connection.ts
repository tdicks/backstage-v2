import { onlineManager, useIsMutating } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

export type ConnectionState = 'idle' | 'saving' | 'offline' | 'offline-with-changes';

function subscribe(onChange: () => void): () => void {
    return onlineManager.subscribe(onChange);
}

export function useIsOnline(): boolean {
    return useSyncExternalStore(subscribe, () => onlineManager.isOnline(), () => true);
}

/**
 * Whether anything is waiting to reach the server, and whether we have signal.
 * Mutations made while offline are paused by TanStack Query and still count as pending.
 */
export function useConnectionState(): ConnectionState {
    const isOnline = useIsOnline();
    const pending = useIsMutating();

    if (!isOnline) {
        return pending > 0 ? 'offline-with-changes' : 'offline';
    }

    return pending > 0 ? 'saving' : 'idle';
}
