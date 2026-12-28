import { useQuery } from '@tanstack/react-query';
import { FilterPills } from '@/components/FilterPills';
import { PersonFace } from '@/components/PersonFace';
import { PersonLink } from '@/components/PersonLink';
import { startTime as timeWords } from '@/lib/dates';
import { jamGoingQueryOptions } from './queries';

/**
 * Who's going (agreed 2026-12-28, mock-up https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5): everyone
 * who said they're going, you first then A–Z, with the parts they play and roughly when they'll
 * arrive. Part pills answer "is a drummer coming?": Everyone, then each part by how many play it.
 */
export function WhosGoingView({ jamId, part, onPart }: { jamId: number; part: string | null; onPart: (part: string | null) => void }) {
    const { data } = useQuery(jamGoingQueryOptions(jamId));

    if (data === undefined) {
        return null;
    }

    const counts = new Map<string, number>();
    data.people.forEach(({ parts }) => parts.forEach((each) => counts.set(each, (counts.get(each) ?? 0) + 1)));
    const parts = [...counts.entries()].sort(([a, first], [b, second]) => second - first || a.localeCompare(b));
    const chosen = part !== null && counts.has(part) ? part : null;
    const people = chosen === null ? data.people : data.people.filter(({ parts: theirs }) => theirs.includes(chosen));

    return (
        <>
            <p className="-mt-2 text-body font-semibold text-desk-ink">{data.jam.name}</p>
            {parts.length > 0 ? (
                <FilterPills
                    label="Parts"
                    pills={[
                        { value: '', label: 'Everyone', count: data.people.length },
                        ...parts.map(([name, count]) => ({ value: name, label: name, count })),
                    ]}
                    value={chosen ?? ''}
                    onChange={(value) => onPart(value === '' ? null : value)}
                />
            ) : null}
            <p className="-mt-1 text-detail text-desk-muted">
                {people.length} going{chosen === null ? '' : ` who play ${chosen.toLowerCase()}`}
            </p>
            {people.length > 0 ? (
                <ul className="paper flex flex-col rounded-[4px] px-4">
                    {people.map(({ person, parts: theirs, arriving_at }) => (
                        <li key={person.id} className="flex min-h-14 items-center gap-2.5 border-t border-rule py-1.5 first:border-t-0">
                            <PersonFace name={person.name} photoUrl={person.photo_url} isYou={person.kind === 'you'} className="size-7 text-tag" />
                            <span className="flex min-w-0 flex-1 flex-col text-body">
                                {person.kind === 'you' ? (
                                    <span>You</span>
                                ) : person.kind === 'former' ? (
                                    <span className="text-muted">{person.name}</span>
                                ) : (
                                    <PersonLink personId={person.id} from="Who’s going" className="self-start">
                                        {person.name}
                                    </PersonLink>
                                )}
                                {theirs.length > 0 ? <span className="text-detail text-muted">{theirs.join(' · ')}</span> : null}
                            </span>
                            {arriving_at ? <span className="text-detail whitespace-nowrap text-muted">from about {timeWords(arriving_at)}</span> : null}
                        </li>
                    ))}
                </ul>
            ) : null}
        </>
    );
}
