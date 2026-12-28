import { ChevronDownIcon } from '@heroicons/react/20/solid';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PersonFace } from './PersonFace';
import { PersonLink } from './PersonLink';

/** How many names a list of people unfolds to; past that, "All N ›" opens a page of them. */
export const PEOPLE_UNFOLDED = 10;

export type UnfoldPerson = { id: number; name: string; kind: string; photo_url: string | null };

/**
 * The names behind a few faces, unfolded in place under them (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5): two columns, you first, at most ten. Each name
 * opens their card; a former member stays plain. `more` is the "All 18 going ›" link, shown when
 * there are more people than fit.
 */
export function PeopleUnfold({
    id,
    people,
    you,
    from,
    more,
}: {
    id: string;
    people: UnfoldPerson[];
    you: { name: string; photoUrl: string | null } | null;
    from: string;
    more: ReactNode;
}) {
    const shown = people.slice(0, PEOPLE_UNFOLDED - (you === null ? 0 : 1));

    return (
        <div id={id} className="pb-2">
            <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 pt-1 text-detail">
                {you !== null ? (
                    <li className="flex min-h-8 min-w-0 items-center gap-1.5">
                        <PersonFace name={you.name} photoUrl={you.photoUrl} isYou className="size-6 text-tag" />
                        <span className="truncate">You</span>
                    </li>
                ) : null}
                {shown.map((person) => (
                    <li key={person.id} className="flex min-h-8 min-w-0 items-center gap-1.5">
                        <PersonFace name={person.name} photoUrl={person.photo_url} className="size-6 text-tag" />
                        {person.kind === 'former' ? (
                            <span className="truncate text-muted">{person.name}</span>
                        ) : (
                            <PersonLink personId={person.id} from={from} className="truncate">
                                {person.name}
                            </PersonLink>
                        )}
                    </li>
                ))}
            </ul>
            {more}
        </div>
    );
}

/** The ⌄ after a few faces and a count, turned over while the names are unfolded. */
export function UnfoldChevron({ isOpen }: { isOpen: boolean }) {
    return <ChevronDownIcon className={cn('size-4 flex-none transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} aria-hidden="true" />;
}
