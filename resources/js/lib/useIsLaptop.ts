import { useSyncExternalStore } from 'react';

/** The width at which pages go into two columns: Tailwind's `lg`, 64rem. */
const laptop = '(width >= 64rem)';

const subscribe = (onChange: () => void): (() => void) => {
    const query = window.matchMedia?.(laptop);
    query?.addEventListener('change', onChange);

    return () => query?.removeEventListener('change', onChange);
};

/**
 * Whether the screen is laptop-wide, for the few things that move to another place on a laptop rather
 * than only changing shape there (the songbook's A–Z goes into the left column). Anything that only
 * changes shape uses `lg:` classes instead.
 */
export function useIsLaptop(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia?.(laptop).matches ?? false,
        () => false,
    );
}
