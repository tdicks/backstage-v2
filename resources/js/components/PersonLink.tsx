import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { cameFrom } from './BackLink';
import { cn } from '@/lib/cn';

/** Ink words with a link-blue dotted underline: the look of a name that opens someone's card (agreed 2026-12-26). */
export const personLink =
    'font-semibold text-ink underline decoration-link decoration-dotted decoration-2 underline-offset-3 focus-visible:outline-2 focus-visible:outline-ink';

/**
 * A name that opens their person card. `from` names the place you're on, for the card's back link
 * ("‹ Friday jam").
 */
export function PersonLink({ personId, from, className, children }: { personId: number; from: string; className?: string; children: ReactNode }) {
    return (
        <Link to="/people/$personId" params={{ personId }} state={cameFrom(from)} className={cn(personLink, className)}>
            {children}
        </Link>
    );
}

/**
 * "Priya Shah's card ›" at the top of a note's tray: names on the sheet lead to cards (agreed
 * 2026-12-26). Nothing for former members, who have no card.
 */
export function CardLink({ person }: { person: { id: number; name: string; kind: string } | null }) {
    if (person === null || person.kind === 'former') {
        return null;
    }

    return (
        <PersonLink personId={person.id} from="Back" className="relative -mt-1 inline-flex min-h-10 items-center gap-0.5 text-detail">
            {person.name}'s card
            <ChevronRightIcon className="size-4" aria-hidden="true" />
        </PersonLink>
    );
}
