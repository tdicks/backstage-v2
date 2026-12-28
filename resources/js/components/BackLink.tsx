import { ChevronLeftIcon } from '@heroicons/react/20/solid';
import { Link, useCanGoBack, useRouter, useRouterState } from '@tanstack/react-router';

declare module '@tanstack/history' {
    interface HistoryState {
        /** The place a link was followed from ("Songbook", "Friday jam"), for the next page's back link. */
        from?: string;
    }
}

/** History state for a link, so the page it opens says "‹ {place}" and goes back there. */
export function cameFrom(place: string): { from: string } {
    return { from: place };
}

const backClass =
    '-ml-1 inline-flex min-h-11 items-center gap-1 self-start text-body font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink';

/**
 * "‹ Songbook" at the top of a page (agreed 2026-12-22). Followed from somewhere in the app, it
 * names that place and goes back a step, so its filters, search and scroll come back too. Opened
 * any other way (a shared link, a notification), it opens the page's natural home instead.
 */
export function BackLink({ to, label }: { to: '/' | '/jams' | '/sets' | '/songbook' | '/you' | '/you/people'; label: string }) {
    const router = useRouter();
    const canGoBack = useCanGoBack();
    const from = useRouterState({ select: (state) => state.location.state.from });

    if (from !== undefined && canGoBack) {
        return (
            <button type="button" onClick={() => router.history.back()} className={backClass}>
                <ChevronLeftIcon className="size-5" aria-hidden="true" />
                {from}
            </button>
        );
    }

    return (
        <Link to={to} className={backClass}>
            <ChevronLeftIcon className="size-5" aria-hidden="true" />
            {label}
        </Link>
    );
}
