import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { FilterPills } from '@/components/FilterPills';
import { PersonFace } from '@/components/PersonFace';
import { PersonLink } from '@/components/PersonLink';
import { setPlayingQueryOptions, type SetPlaying } from './queries';

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "Runs the set · Vocals on 4 songs · Keys on 1". */
function whatTheyPlay({ role, parts }: SetPlaying['people'][number]): string {
    const roleWords = role === 'runs' ? ['Runs the set'] : role === 'collaborator' ? ['Collaborator'] : [];
    const partWords = parts.map(({ part, songs }, index) => `${part} on ${index === 0 ? counted(songs, 'song', 'songs') : songs}`);

    return [...roleWords, ...partWords].join(' · ');
}

/**
 * Who's playing (agreed 2026-12-28, mock-up https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5):
 * everyone on a set, whoever runs it first, then you, then A–Z, with what they're on. Part pills
 * are the set's own parts, by how many people are on each.
 */
export function WhosPlayingView({ setId, part, onPart }: { setId: number; part: string | null; onPart: (part: string | null) => void }) {
    const { data } = useQuery(setPlayingQueryOptions(setId));

    if (data === undefined) {
        return null;
    }

    const counts = new Map<string, number>();
    data.people.forEach(({ parts }) => parts.forEach((each) => counts.set(each.part, (counts.get(each.part) ?? 0) + 1)));
    const parts = [...counts.entries()].sort(([a, first], [b, second]) => second - first || a.localeCompare(b));
    const chosen = part !== null && counts.has(part) ? part : null;
    const people = chosen === null ? data.people : data.people.filter(({ parts: theirs }) => theirs.some((each) => each.part === chosen));

    return (
        <>
            <Link
                to="/sets/$setId"
                params={{ setId }}
                state={cameFrom('Who’s playing')}
                className="-mt-2 self-start text-body font-semibold text-desk-ink focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                {data.set.name} ›
            </Link>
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
                {chosen === null
                    ? `${counted(people.length, 'person', 'people')} · ${counted(data.songs_count, 'song', 'songs')}`
                    : `${counted(people.length, 'person', 'people')} on ${chosen.toLowerCase()}`}
            </p>
            {people.length > 0 ? (
                <ul className="paper flex flex-col rounded-[4px] px-4">
                    {people.map((each) => (
                        <li key={each.person.id} className="flex min-h-14 items-center gap-2.5 border-t border-rule py-1.5 first:border-t-0">
                            <PersonFace
                                name={each.person.name}
                                photoUrl={each.person.photo_url}
                                isYou={each.person.kind === 'you'}
                                className="size-7 text-tag"
                            />
                            <span className="flex min-w-0 flex-1 flex-col text-body">
                                {each.person.kind === 'you' ? (
                                    <span>You</span>
                                ) : (
                                    <PersonLink personId={each.person.id} from="Who’s playing" className="self-start">
                                        {each.person.name}
                                    </PersonLink>
                                )}
                                {whatTheyPlay(each) !== '' ? <span className="text-detail text-muted">{whatTheyPlay(each)}</span> : null}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : null}
        </>
    );
}
