import createClient, { type Middleware } from 'openapi-fetch';
import { socketId } from '../realtime/echo';
import { BUILD_HEADER, noteLiveBuild } from '../newVersion';
import type { paths } from './schema';

/**
 * Error thrown for any non-2xx response, carrying the status and the parsed body
 * so callers can react to 401, 409 and 422 without re-reading the response.
 */
export class ApiError extends Error {
    constructor(
        public readonly status: number,
        public readonly body: unknown,
    ) {
        super(`API request failed with status ${status}`);
        this.name = 'ApiError';
    }
}

/** Laravel's 422 body. */
export type ValidationErrorBody = {
    message: string;
    errors: Record<string, string[]>;
};

export function isValidationError(error: unknown): error is ApiError & { body: ValidationErrorBody } {
    return error instanceof ApiError && error.status === 422;
}

function readCookie(name: string): string | undefined {
    const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));

    return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/** Sends Laravel's XSRF cookie back as a header, as Sanctum expects for cookie sessions. */
const xsrfMiddleware: Middleware = {
    onRequest({ request }) {
        request.headers.set('Accept', 'application/json');
        request.headers.set('X-Requested-With', 'XMLHttpRequest');

        const token = readCookie('XSRF-TOKEN');
        if (token) {
            request.headers.set('X-XSRF-TOKEN', token);
        }

        // So a change this tab makes isn't sent back to it as a live update.
        const socket = socketId();
        if (socket) {
            request.headers.set('X-Socket-ID', socket);
        }

        return request;
    },
};

/** The one API client. Never call fetch directly from components. */
export const api = createClient<paths>({
    baseUrl: `${window.location.origin}/api/v1`,
    credentials: 'same-origin',
    // Look fetch up on each call so it can be swapped in tests and wrapped by the offline queue later.
    fetch: (request) => globalThis.fetch(request),
});

/** Every response says which build is live, so an app left open knows when there's a new version. */
const buildMiddleware: Middleware = {
    onResponse({ response }) {
        noteLiveBuild(response.headers.get(BUILD_HEADER));

        return response;
    },
};

api.use(xsrfMiddleware, buildMiddleware);

/** Fetches the CSRF cookie. Call once before the first state-changing request of a visit. */
export async function ensureCsrfCookie(): Promise<void> {
    if (readCookie('XSRF-TOKEN')) {
        return;
    }

    await fetch(`${window.location.origin}/sanctum/csrf-cookie`, { credentials: 'same-origin' });
}

/**
 * Unwraps an openapi-fetch result: returns the data, or throws an ApiError.
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
    if (!result.response.ok || result.data === undefined) {
        throw new ApiError(result.response.status, result.error);
    }

    return result.data;
}
