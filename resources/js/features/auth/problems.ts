import { ApiError, isValidationError } from '@/lib/api/client';

/** The first error for a field from a 422, if any. */
export function fieldError(error: unknown, field: string): string | undefined {
    return isValidationError(error) ? error.body.errors[field]?.[0] : undefined;
}

/** Plain words for anything that isn't a field error. */
export function otherProblem(error: unknown): string | undefined {
    if (!error || isValidationError(error)) {
        return undefined;
    }

    if (error instanceof ApiError && error.status === 429) {
        return 'Give it a minute before trying again.';
    }

    return "That didn't go through. Check your signal and try again.";
}
