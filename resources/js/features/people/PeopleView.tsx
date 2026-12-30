import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { cameFrom } from '@/components/BackLink';
import { FilterPills, type FilterPill } from '@/components/FilterPills';
import { PersonFace } from '@/components/PersonFace';
import { rowList, rowTap, RowSign, RowWords } from '@/components/Row';
import { SearchBox } from '@/components/SearchBox';
import { cn } from '@/lib/cn';
import { peopleQueryOptions, type DirectoryPerson } from './queries';

const EVERYONE = '';

/** Everyone, then each part someone plays, most players first, each with how many. */
export function partPills(people: DirectoryPerson[]): FilterPill<string>[] {
    const counts = new Map<string, number>();
    people.forEach((person) => person.parts.forEach((part) => counts.set(part, (counts.get(part) ?? 0) + 1)));

    return [
        { value: EVERYONE, label: 'Everyone', count: people.length },
        ...[...counts.entries()]
            .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
            .map(([part, count]) => ({ value: part, label: part, count })),
    ];
}

/** Their name or their few words, as v1's directory searched. */
function matches(person: DirectoryPerson, typed: string): boolean {
    const needle = typed.trim().toLowerCase();

    return needle === '' || person.name.toLowerCase().includes(needle) || (person.bio ?? '').toLowerCase().includes(needle);
}

/**
 * People, under You (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * everyone A–Z with what they play, the same pills as Sets and the Songbook ("Who plays bass?" is one
 * tap), and a search that looks in names and bios. Each opens their card.
 */
/**
 * On a laptop, people two across (agreed 2026-12-30, board R of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu),
 * a rule above each row but the first two.
 */
const peopleTwoAcross = 'lg:grid lg:grid-cols-2 lg:gap-x-6 lg:divide-y-0 lg:[&>li]:border-t lg:[&>li]:border-rule lg:[&>li:nth-child(-n+2)]:border-t-0';

export function PeopleView() {
    const { data: people } = useQuery(peopleQueryOptions());
    const [part, setPart] = useState(EVERYONE);
    const [typed, setTyped] = useState('');

    if (!people) {
        return null;
    }

    const shown = people.filter((person) => (part === EVERYONE || person.parts.includes(part)) && matches(person, typed));

    return (
        <>
            <SearchBox label="Find someone" value={typed} onChange={setTyped} placeholder="Find someone" />
            <FilterPills label="Plays" pills={partPills(people)} value={part} onChange={setPart} />
            {shown.length === 0 ? (
                <p className="text-body text-desk-muted">No one found.</p>
            ) : (
                <ul aria-label="People" className={cn('paper rounded-[4px] px-4', rowList, peopleTwoAcross)}>
                    {shown.map((person) => (
                        <li key={person.id}>
                            <Link to="/people/$personId" params={{ personId: person.id }} state={cameFrom('People')} className={rowTap}>
                                <PersonFace
                                    name={person.name}
                                    photoUrl={person.photo_url}
                                    isYou={person.is_you}
                                    className={cn('size-10 text-detail', person.is_you && 'ring-2 ring-you ring-offset-2 ring-offset-surface')}
                                />
                                <RowWords
                                    title={
                                        <>
                                            {person.name}
                                            {person.is_you ? <span className="font-normal text-you-ink"> (you)</span> : null}
                                            {person.is_hidden ? <span className="font-normal text-muted"> · hidden from lists</span> : null}
                                        </>
                                    }
                                    detail={person.parts.length > 0 ? person.parts.join(', ') : undefined}
                                />
                                <RowSign kind="page" />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
