import { PlusIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { DeskHeading } from '@/components/DeskHeading';
import { PersonFace } from '@/components/PersonFace';
import { rowList, rowTap, RowSign, RowWords } from '@/components/Row';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { personCardQueryOptions, type PersonCard } from './queries';

/** "Lead Vocals, Keys": the parts alone, as some aren't played (issue #8). */
export function playsInWords(parts: string[]): string {
    return parts.join(', ');
}

type CardSet = PersonCard['sets'][number];

/** "Friday jam, Fri 9 Jan · runs it · vocals on 4 songs". */
function setInWords(set: CardSet): string {
    return [
        `${set.jam}, ${jamDate(set.starts_on)}`,
        set.role === 'runs' ? 'runs the set' : set.role === 'helps' ? 'helps run the set' : null,
        set.parts.map((each) => `${each.part.toLowerCase()} on ${each.songs} ${each.songs === 1 ? 'song' : 'songs'}`).join(', ') || null,
    ]
        .filter(Boolean)
        .join(' · ');
}

/** On your own card, what's missing is an amber prompt that leads to About you. */
function Prompt({ children }: { children: string }) {
    return (
        <Link to="/you/about" className="inline-flex min-h-11 items-center gap-1 self-start font-semibold text-action-ink underline underline-offset-3">
            <PlusIcon className="size-4" aria-hidden="true" />
            {children}
        </Link>
    );
}

/**
 * A person's card (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * the same three things as About you (photo, what they play, a few words), the sets they're on that
 * are coming up, and how many they've been on.
 */
export function PersonCardView({ personId }: { personId: number }) {
    const { data: person } = useQuery(personCardQueryOptions(personId));

    if (!person) {
        return null;
    }

    const isEmpty = person.parts.length === 0;

    return (
        <>
            <div className="paper flex flex-col items-center gap-3 rounded-[4px] px-4 py-5 text-center lg:col-start-1">
                <PersonFace name={person.name} photoUrl={person.photo_url} isYou={person.is_you} className="size-28 text-title" />
                <div className="flex flex-col gap-0.5">
                    <h1 className="font-display text-title">{person.name}</h1>
                    {person.is_hidden ? <p className="text-detail text-muted">Hidden from lists · only admins see this account in them</p> : null}
                    {isEmpty && !person.is_guest ? null : (
                        <p className={cn('text-body', isEmpty ? 'text-muted' : 'font-semibold')}>{isEmpty ? 'A guest' : playsInWords(person.parts)}</p>
                    )}
                </div>
                {person.tonight ? (
                    // For the host and admins while the jam is on: who wrote a guest in (agreed 2026-12-27).
                    <p className="flex w-full flex-col rounded-[4px] bg-page px-3.5 py-2.5 text-left">
                        <b className="text-body font-semibold">Here at {person.tonight.jam}</b>
                        <span className="text-detail text-muted">
                            {['Since ' + person.tonight.since, person.tonight.written_in_by ? `written in by ${person.tonight.written_in_by}` : null]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                    </p>
                ) : null}
                {person.bio ? <p className="w-full rounded-[4px] bg-page px-3.5 py-3 text-left text-body whitespace-pre-line">{person.bio}</p> : null}
                {person.is_you && (!person.photo_url || !person.bio || isEmpty) ? (
                    <div className="flex flex-col items-center">
                        {!person.photo_url ? <Prompt>Add a photo</Prompt> : null}
                        {!person.bio ? <Prompt>A few words about you</Prompt> : null}
                        {isEmpty ? <Prompt>Say what you play</Prompt> : null}
                    </div>
                ) : null}
            </div>
            <div className="flex flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:pt-8">
                <DeskHeading>Coming up</DeskHeading>
                {person.sets.length === 0 ? (
                    <p className="text-body text-desk-muted">Not on any sets coming up.</p>
                ) : (
                    <ul aria-label="Coming up" className={cn('paper rounded-[4px] px-4', rowList)}>
                        {person.sets.map((set) => (
                            <li key={set.id}>
                                <Link to="/sets/$setId" params={{ setId: set.id }} state={cameFrom(person.name)} className={rowTap}>
                                    <RowWords title={set.name} detail={setInWords(set)} />
                                    <RowSign kind="page" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                {person.sets_played > 0 ? (
                    <p className="text-body text-desk-muted">
                        On {person.sets_played} {person.sets_played === 1 ? 'set' : 'sets'} since joining
                    </p>
                ) : null}
            </div>
        </>
    );
}
