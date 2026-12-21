import Echo from 'laravel-echo';
import Pusher, { type ChannelAuthorizationCallback } from 'pusher-js';
import { useSyncExternalStore } from 'react';

/**
 * Live updates: one websocket to Reverb, opened the first time a sheet asks for it. Where to connect
 * comes from the page shell at runtime (`<meta name="app-live">`); without it (local dev without
 * Reverb, tests) there's no socket and sheets fall back to fetching every so often.
 */

type LiveConfig = { key: string; host: string; port: number; scheme: string };

/** `none`: live updates aren't set up. `connecting` covers the first connect and every retry. */
export type Connection = 'none' | 'connecting' | 'connected' | 'lost';

let echo: Echo<'reverb'> | null = null;
let connection: Connection = 'none';
const listeners = new Set<() => void>();

function readConfig(): LiveConfig | null {
    const content = document.querySelector<HTMLMetaElement>('meta[name="app-live"]')?.content;

    if (!content) {
        return null;
    }

    try {
        return JSON.parse(content) as LiveConfig;
    } catch {
        return null;
    }
}

function setConnection(next: Connection) {
    if (next !== connection) {
        connection = next;
        listeners.forEach((listener) => listener());
    }
}

function readCookie(name: string): string | undefined {
    const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));

    return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/** The shared connection, or null when live updates aren't set up. */
export function getEcho(): Echo<'reverb'> | null {
    if (echo !== null) {
        return echo;
    }

    const config = readConfig();

    if (config === null) {
        return null;
    }

    const isSecure = config.scheme === 'https';

    echo = new Echo({
        broadcaster: 'reverb',
        Pusher,
        key: config.key,
        wsHost: config.host,
        wsPort: config.port,
        wssPort: config.port,
        forceTLS: isSecure,
        // Both: over https pusher-js connects with its 'ws' transport (TLS on), so ['wss'] alone never connects.
        enabledTransports: ['ws', 'wss'],
        // Joining a jam's channel signs in with the same session cookie as the API.
        authorizer: (channel: { name: string }) => ({
            authorize: (socketId: string, callback: ChannelAuthorizationCallback) => {
                fetch(`${window.location.origin}/api/broadcasting/auth`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-XSRF-TOKEN': readCookie('XSRF-TOKEN') ?? '',
                    },
                    body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
                })
                    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`auth ${response.status}`))))
                    .then((data) => callback(null, data))
                    .catch((error: Error) => callback(error, null));
            },
        }),
    });

    setConnection('connecting');
    const pusher = (echo.connector as unknown as { pusher: Pusher }).pusher;
    pusher.connection.bind('state_change', ({ current }: { current: string }) => {
        setConnection(current === 'connected' ? 'connected' : current === 'connecting' || current === 'initialized' ? 'connecting' : 'lost');
    });

    return echo;
}

/** This tab's socket, sent with API writes so the change isn't echoed back to it. */
export function socketId(): string | undefined {
    return echo?.socketId() ?? undefined;
}

export function currentConnection(): Connection {
    return connection;
}

export function useConnection(): Connection {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);

            return () => listeners.delete(listener);
        },
        () => connection,
        () => connection,
    );
}

/** For tests: forget the connection. */
export function resetLive(next: Connection = 'none') {
    echo = null;
    setConnection(next);
}

/** For tests: pretend the connection changed. */
export function setConnectionForTests(next: Connection) {
    setConnection(next);
}
