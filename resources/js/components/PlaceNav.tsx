import { BookOpenIcon, HomeIcon, QueueListIcon, TicketIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import { homeQueryOptions } from '@/features/home/queries';
import type { ComponentType, SVGProps } from 'react';

type Place = {
    to: '/' | '/jams' | '/sets' | '/songbook' | '/you';
    label: string;
    Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

/** The five places. Nothing else belongs at the top level (see product principles). */
export const PLACES: readonly Place[] = [
    { to: '/', label: 'Home', Icon: HomeIcon },
    { to: '/jams', label: 'Jams', Icon: TicketIcon },
    { to: '/sets', label: 'Sets', Icon: QueueListIcon },
    { to: '/songbook', label: 'Songbook', Icon: BookOpenIcon },
    { to: '/you', label: 'You', Icon: UserCircleIcon },
];

/** Pages under Home that aren't under its address, so Home stays the current place on them. */
const HOME_SUBPAGES = ['/parts'];

// While Search everything is open on a laptop, Search in the header is the current one instead.
const currentProps = {
    className: 'is-current text-desk-action md:bg-surface md:text-ink md:in-data-finding:bg-transparent! md:in-data-finding:text-desk-muted!',
    'aria-current': 'page',
} as const;

/**
 * Bottom tab bar on phones, a row of links in the header on larger screens. Home carries how many
 * asks are waiting on you.
 */
export function PlaceNav() {
    const { data: needsYou = 0 } = useQuery({ ...homeQueryOptions(), select: (home) => home.needs_you.filter((item) => item.kind !== 'free-part').length });
    const isOnHomeSubpage = useRouterState({ select: (state) => HOME_SUBPAGES.some((page) => state.location.pathname.startsWith(page)) });

    return (
        <nav
            aria-label="Main"
            className="stays-put-tabs fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-desk-bar pb-(--home-bar-room) md:static md:border-0 md:bg-transparent md:pb-0"
        >
            <ul className="mx-auto grid max-w-lg grid-cols-5 md:flex md:max-w-none md:gap-1">
                {PLACES.map(({ to, label, Icon }) => (
                    <li key={to}>
                        <Link
                            to={to}
                            activeOptions={{ exact: to === '/' }}
                            data-needs-you={to === '/' ? needsYou : undefined}
                            className="group flex min-h-14 flex-col items-center justify-center gap-0.5 text-tag focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-desk-ink md:min-h-10 md:flex-row md:gap-2 md:rounded-lg md:px-3.5 md:text-body"
                            // Only one of these applies, so the colours never fight (the current place was invisible when both did).
                            activeProps={currentProps}
                            // Home's subpages (Parts you could play) keep Home current (agreed 2026-12-28).
                            inactiveProps={to === '/' && isOnHomeSubpage ? currentProps : { className: 'text-desk-muted' }}
                        >
                            {/* On a phone the current place's icon sits in a pill. */}
                            <span className="relative rounded-full px-4 py-0.5 group-[.is-current]:bg-desk-action/20 md:p-0 md:group-[.is-current]:bg-transparent">
                                <Icon className="size-6 md:size-5" aria-hidden="true" />
                                {to === '/' && needsYou > 0 ? (
                                    <span aria-hidden="true" className="absolute -top-1 left-7.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-desk-action px-1 text-tag leading-none font-bold text-ink ring-2 ring-desk-bar md:-top-1.5 md:left-3">
                                        {needsYou}
                                    </span>
                                ) : null}
                            </span>
                            {label}
                            {to === '/' && needsYou > 0 ? <span className="sr-only">, {needsYou} need you</span> : null}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
