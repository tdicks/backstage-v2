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
 * Someone's name in a tray's heading ("Priya Shah's on drums"): it opens their card (agreed
 * 2026-12-26). Former members stay plain; they have no card.
 */
export function PersonName({ person, from = 'Back' }: { person: { id: number; name: string; kind: string } | null; from?: string }) {
    if (person === null) {
        return <>Someone</>;
    }

    if (person.kind === 'former') {
        return <>{person.name}</>;
    }

    return (
        <PersonLink personId={person.id} from={from} className="font-bold">
            {person.name}
        </PersonLink>
    );
}
