import { BookOpenIcon, CalendarDaysIcon, HomeIcon, QueueListIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import { Link } from '@tanstack/react-router';
import type { ComponentType, SVGProps } from 'react';

type Place = {
    to: '/' | '/jams' | '/my-sets' | '/songbook' | '/you';
    label: string;
    Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

/** The five places. Nothing else belongs at the top level (see product principles). */
export const PLACES: readonly Place[] = [
    { to: '/', label: 'Home', Icon: HomeIcon },
    { to: '/jams', label: 'Jams', Icon: CalendarDaysIcon },
    { to: '/my-sets', label: 'My sets', Icon: QueueListIcon },
    { to: '/songbook', label: 'Songbook', Icon: BookOpenIcon },
    { to: '/you', label: 'You', Icon: UserCircleIcon },
];

/**
 * Bottom tab bar on phones, a row of links in the header on larger screens.
 */
export function PlaceNav() {
    return (
        <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-desk-bar pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0"
        >
            <ul className="mx-auto grid max-w-lg grid-cols-5 md:flex md:max-w-none md:gap-1">
                {PLACES.map(({ to, label, Icon }) => (
                    <li key={to}>
                        <Link
                            to={to}
                            activeOptions={{ exact: to === '/' }}
                            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-desk-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-desk-ink md:min-h-10 md:flex-row md:gap-2 md:rounded-lg md:px-3.5 md:text-sm"
                            activeProps={{ className: 'text-desk-action md:bg-surface md:text-ink', 'aria-current': 'page' }}
                        >
                            <Icon className="size-6 md:size-5" aria-hidden="true" />
                            {label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
