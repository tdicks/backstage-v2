import { useEffect, useState } from 'react';

/** The value once it has stopped changing for a moment, so a lookup waits for typing to pause. */
export function useDebouncedValue<T>(value: T, delayMs = 350): T {
    const [settled, setSettled] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delayMs);

        return () => clearTimeout(timer);
    }, [value, delayMs]);

    return settled;
}
