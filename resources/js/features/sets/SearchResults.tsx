import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { DeskHeading } from '@/components/DeskHeading';
import { RowSign, rowList, rowTap } from '@/components/Row';
import { ordinal } from '@/features/sheet/tonight';
import { cn } from '@/lib/cn';
import { dayWordTitle, jamDate } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import type { ListedSet } from './queries';

type ListedSong = ListedSet['songs'][number];
type FoundSong = { set: ListedSet; song: ListedSong };

function has(text: string | null | undefined, lower: string): boolean {
    return text !== null && text !== undefined && text.toLowerCase().includes(lower);
}

/**
 * Splits what the search found: sets matched by their name or who runs them, and songs matched by
 * title or artist, each with its set. A set the server found some other way (a collaborator, say)
 * stays under Sets, so nothing it found goes missing.
 */
export function splitFound(sets: ListedSet[], search: string): { sets: ListedSet[]; songs: FoundSong[] } {
    const lower = search.toLowerCase();
    const songs: FoundSong[] = [];
    const found: ListedSet[] = [];

    for (const set of sets) {
        const matching = set.songs.filter((song) => has(song.title, lower) || has(song.artist, lower));
        songs.push(...matching.map((song) => ({ set, song })));

        if (has(set.name, lower) || has(set.run_by, lower) || matching.length === 0) {
            found.push(set);
        }
    }

    return { sets: found, songs };
}

/** The search's text tinted where it matches, so you can see why a row is there. */
function Tinted({ text, search }: { text: string; search: string }) {
    const at = search === '' ? -1 : text.toLowerCase().indexOf(search.toLowerCase());

    if (at === -1) {
        return <>{text}</>;
    }

    return (
        <>
            {text.slice(0, at)}
            <mark className="rounded-[2px] bg-action-soft px-px text-inherit">{text.slice(at, at + search.length)}</mark>
            {text.slice(at + search.length)}
        </>
    );
}

/** "Fri 8 Jan · Friday jam", "tonight · 2nd up",  "Not scheduled yet", or a past set's "Fri 14 Nov · 8 of 9 played". */
function whenAndWhere(set: ListedSet): string {
    if (set.jam === null) {
        return 'Not scheduled yet';
    }

    if (set.when === 'past') {
        return `${jamDate(set.jam.starts_on)} · ${set.played_count} of ${set.song_count} played`;
    }

    if (set.when === 'tonight') {
        if (set.place?.state === 'on_now') {
            return 'On now';
        }

        const day = dayWordTitle(set.jam.day_word);

        return set.place?.place ? `${day} · ${ordinal(set.place.place)} up` : day;
    }

    return `${jamDate(set.jam.starts_on)} · ${set.jam.name}`;
}

function whose(set: ListedSet): string | null {
    if (set.role === 'runs') {
        return 'Your set';
    }

    return set.run_by === null ? null : `${set.run_by}’s set`;
}

/** What a found song means for you: "✓ You: bass" in blue, or "1 open part" in amber while it takes names. */
function ForYou({ set, song }: FoundSong) {
    if (song.your_parts.length > 0) {
        return <span className="font-semibold whitespace-nowrap text-you-ink">✓ You: {listInWords(song.your_parts.map((part) => part.toLowerCase()))}</span>;
    }

    const isTaking = set.when !== 'past' && (set.jam === null || set.is_taking_names);

    if (!isTaking || song.free_parts.length === 0) {
        return null;
    }

    return (
        <span className="font-semibold whitespace-nowrap text-action-ink">
            {song.free_parts.length === 1 ? '1 open part' : `${song.free_parts.length} open parts`}
        </span>
    );
}

function FoundRow({ set, label, children }: { set: ListedSet; label: string; children: React.ReactNode }) {
    return (
        <li className={cn(set.when === 'past' && 'opacity-75')}>
            <Link to="/sets/$setId" params={{ setId: set.id }} state={cameFrom('Sets')} aria-label={label} className={cn(rowTap, 'text-body')}>
                <span className="min-w-0 flex-1">{children}</span>
                <RowSign kind="page" />
            </Link>
        </li>
    );
}

/**
 * Searching Sets (agreed 2026-12-24, mock-up https://claude.ai/artifact/6xwCC4Ztpf29AAZaV2yPkG):
 * "Sets", found by name or who runs them, then "Songs", a row per song on a set saying which set
 * and jam it's on and what it means for you. Past matches go last in each, faded. An empty section
 * isn't shown; the same search in the Songbook is always at the bottom.
 */
export function SearchResults({ current, past, search }: { current: ListedSet[]; past: ListedSet[]; search: string }) {
    const now = splitFound(current, search);
    const before = splitFound(past, search);
    const sets = [...now.sets, ...before.sets];
    const songs = [...now.songs, ...before.songs];

    return (
        <>
            {sets.length === 0 && songs.length === 0 ? <p className="text-body text-desk-muted">No sets or songs with “{search}”.</p> : null}
            {sets.length > 0 ? (
                <section aria-labelledby="found-sets">
                    <DeskHeading>
                        <span id="found-sets">Sets</span> <span className="font-normal text-desk-muted">{sets.length}</span>
                    </DeskHeading>
                    <ul aria-label="Sets found" className={cn('paper rounded-[4px] px-4 shadow-(--note-shadow)', rowList)}>
                        {sets.map((set) => (
                            <FoundRow key={set.id} set={set} label={set.name}>
                                <b className="block font-semibold">
                                    <Tinted text={set.name} search={search} />
                                </b>
                                <span className="block text-detail text-muted">{[whose(set), whenAndWhere(set)].filter(Boolean).join(' · ')}</span>
                            </FoundRow>
                        ))}
                    </ul>
                </section>
            ) : null}
            {songs.length > 0 ? (
                <section aria-labelledby="found-songs">
                    <DeskHeading>
                        <span id="found-songs">Songs</span> <span className="font-normal text-desk-muted">{songs.length}</span>
                    </DeskHeading>
                    <ul aria-label="Songs found" className={cn('paper rounded-[4px] px-4 shadow-(--note-shadow)', rowList)}>
                        {songs.map(({ set, song }) => (
                            <FoundRow key={`${set.id}-${song.id}`} set={set} label={`${song.title} on ${set.name}`}>
                                <span className="block">
                                    <b className="font-semibold">
                                        <Tinted text={song.title} search={search} />
                                    </b>
                                    <span className="text-muted">
                                        {' · '}
                                        <Tinted text={song.artist} search={search} />
                                    </span>
                                </span>
                                <span className="block text-detail text-muted">
                                    On {set.name} · {set.jam === null ? 'Not scheduled yet' : `${set.jam.name}, ${jamDate(set.jam.starts_on)}`}
                                    <ForYouAfterDot set={set} song={song} />
                                </span>
                            </FoundRow>
                        ))}
                    </ul>
                </section>
            ) : null}
            <Link
                to="/songbook"
                search={{ q: search }}
                className="flex min-h-11 items-center justify-between gap-2 text-body font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                “{search}” in the Songbook
                <span aria-hidden="true">›</span>
            </Link>
        </>
    );
}

/** " · ✓ You: bass", only when there's something to say. */
function ForYouAfterDot(found: FoundSong) {
    const said = ForYou(found);

    return said === null ? null : <> · {said}</>;
}
