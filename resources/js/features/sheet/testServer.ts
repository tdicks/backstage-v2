import { vi } from 'vitest';

export type Call = { url: string; method: string; body: unknown };

export function json(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Stands in for the API in component tests: records every request and answers with `respond`.
 * Returns the recorded calls.
 */
export function fakeApi(respond: (call: Call) => Response | Promise<Response>): Call[] {
    const calls: Call[] = [];
    document.cookie = 'XSRF-TOKEN=test';

    vi.stubGlobal('fetch', async (request: Request) => {
        const text = request.method === 'GET' ? '' : await request.text();
        const call = { url: request.url, method: request.method, body: text === '' ? null : (JSON.parse(text) as unknown) };
        calls.push(call);

        return respond(call);
    });

    return calls;
}
