import { afterEach, describe, expect, it, vi } from 'vitest';

const made: Record<string, unknown>[] = [];

vi.mock('laravel-echo', () => ({
    default: class {
        connector = { pusher: { connection: { bind: () => undefined } } };

        constructor(options: Record<string, unknown>) {
            made.push(options);
        }
    },
}));

const { getEcho, resetLive } = await import('./echo');

afterEach(() => {
    resetLive();
    document.head.querySelector('meta[name="app-live"]')?.remove();
    made.length = 0;
});

function liveConfig(scheme: 'https' | 'http') {
    const meta = document.createElement('meta');
    meta.name = 'app-live';
    meta.content = JSON.stringify({ key: 'key', host: 'ws.example.test', port: scheme === 'https' ? 443 : 8080, scheme });
    document.head.append(meta);
}

describe('getEcho', () => {
    it("connects over https with pusher-js's ws transport allowed (it carries wss)", () => {
        liveConfig('https');

        expect(getEcho()).not.toBeNull();
        expect(made[0]).toMatchObject({ wsHost: 'ws.example.test', wssPort: 443, forceTLS: true });
        expect(made[0]?.enabledTransports).toContain('ws');
    });

    it("doesn't connect when live updates aren't set up", () => {
        expect(getEcho()).toBeNull();
        expect(made).toHaveLength(0);
    });
});
