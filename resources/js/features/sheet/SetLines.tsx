import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tray, TrayRow, TrayRows } from './Tray';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { messageOf } from './queries';
import type { SameSongNote } from './sameSong';
import { filledButton, plainButton } from '@/components/buttons';
import {
    artistSuggestionsOptions,
    deezerSongsOptions,
    partsOptions,
    peopleSearchOptions,
    songSearchOptions,
    useAddToSongbook,
    type DeezerSong,
    type Member,
    type SongbookSong,
    type SongSearchResult,
} from './setQueries';

export const lineButton =
    'inline-flex min-h-11 items-center rounded-[3px] border-[1.5px] border-muted/45 bg-transparent px-3 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
export const field =
    'min-h-11 w-full rounded-[3px] border border-line bg-white/70 px-3 text-input text-ink focus-visible:outline-2 focus-visible:outline-you-ink';
export const match =
    'flex min-h-11 w-full items-center justify-between gap-3 rounded-[3px] border border-line bg-white/70 px-3 py-1.5 text-left text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** A line that opens under the thing you tapped, never a pop-up. */
export function Line({ label, children, className }: { label?: string; children: ReactNode; className?: string }) {
    return (
        <div className={cn('line-open flex flex-wrap items-center gap-2 border-t border-dashed border-rule pt-2.5', className)} role="group" aria-label={label}>
            {label ? <span className="w-full text-body font-semibold">{label}</span> : null}
            {children}
        </div>
    );
}

/** `isQuiet` is for the rarer tools under a line's main choices: smaller, with a dashed edge. */
export function LineButton({
    children,
    onClick,
    tone,
    label,
    isQuiet = false,
}: {
    children: ReactNode;
    onClick: () => void;
    tone?: 'you' | 'problem' | 'go';
    label?: string;
    isQuiet?: boolean;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className={cn(
                lineButton,
                isQuiet && 'min-h-10 border-dashed px-2.5 text-detail',
                tone === 'you' && 'border-you-ink text-you-ink',
                tone === 'problem' && 'text-problem',
                tone === 'go' && 'border-action bg-action text-white',
            )}
        >
            {children}
        </button>
    );
}

type WrittenAs = SongSearchResult['writtenAs'];

/** The little mark beside things that came from Deezer. */
export function DeezerMark() {
    return (
        <span aria-hidden="true" className="inline-grid size-4 shrink-0 place-items-center rounded-[3px] bg-deezer text-tag font-bold text-white">
            D
        </span>
    );
}

/** A song's length as m:ss. */
export function minutes(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Artists the song could be by, as "Artist" is typed: songbook artists, then Deezer's
 * spellings (handy for "Motörhead"). Tap one to fill it in.
 */
function ArtistSuggestions({ typed, onPick }: { typed: string; onPick: (name: string) => void }) {
    const search = useDebouncedValue(typed.trim(), 250);
    const { data } = useQuery(artistSuggestionsOptions(search));
    const suggestions = (data ?? []).filter((artist) => artist.name.toLowerCase() !== typed.trim().toLowerCase());

    if (typed.trim().length < 2 || suggestions.length === 0) {
        return null;
    }

    return (
        <ul className="flex w-full flex-wrap gap-1.5" aria-label="Artists">
            {suggestions.map((artist) => (
                <li key={`${artist.from}-${artist.name}`}>
                    <button
                        type="button"
                        onClick={() => onPick(artist.name)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[3px] border border-line bg-white/70 px-3 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        aria-label={artist.from === 'deezer' ? `${artist.name}, from Deezer` : artist.name}
                    >
                        {artist.from === 'deezer' ? <DeezerMark /> : null}
                        {artist.name}
                    </button>
                </li>
            ))}
        </ul>
    );
}

/**
 * Writing a new song into the songbook: the song and who it's by. When the typing held both
 * ("Megadeth - Symphony of Destruction"), they start split into the two fields.
 */
export function NewSong({
    typed,
    writtenAs,
    onAdded,
    onCancel,
}: {
    typed: string;
    writtenAs: WrittenAs;
    onAdded: (song: SongbookSong) => void;
    onCancel: () => void;
}) {
    const [title, setTitle] = useState(writtenAs?.title ?? typed);
    const [artist, setArtist] = useState(writtenAs?.artist ?? '');
    const addToSongbook = useAddToSongbook();
    const titleId = useId();
    const artistId = useId();

    return (
        <Line>
            <label htmlFor={titleId} className="w-full text-detail font-semibold text-muted">
                Song
            </label>
            <input id={titleId} value={title} onChange={(event) => setTitle(event.target.value)} className={field} />
            <label htmlFor={artistId} className="w-full text-detail font-semibold text-muted">
                Artist
            </label>
            <input id={artistId} autoFocus={writtenAs === null} value={artist} onChange={(event) => setArtist(event.target.value)} className={field} />
            <ArtistSuggestions typed={artist} onPick={setArtist} />
            <p className="w-full text-body text-muted">It starts with vocals, guitar, bass and drums; change the parts on the sheet.</p>
            {addToSongbook.isError ? <p className="w-full text-body text-problem">{messageOf(addToSongbook.error, "Couldn't add the song.")}</p> : null}
            <span className="flex w-full items-center justify-end gap-4">
                <button type="button" onClick={onCancel} className={plainButton}>
                    Cancel
                </button>
                <button
                    type="button"
                    disabled={title.trim() === '' || artist.trim() === '' || addToSongbook.isPending}
                    onClick={() => addToSongbook.mutate({ title: title.trim(), artist: artist.trim() }, { onSuccess: onAdded })}
                    className={filledButton}
                >
                    Add to the songbook
                </button>
            </span>
        </Line>
    );
}

/**
 * "+ Add a song" at the bottom of a set you run: type to search the songbook, tap a song to write
 * it on the set with its usual parts. Under the songbook's matches come original recordings from
 * Deezer that the songbook doesn't have yet; one tap writes it in and on the set. The line stays
 * open for the next song.
 */
/** "Also on Priya's set" under a search result: amber, or green once it's been played tonight. */
export function SameSongTag({ note }: { note: SameSongNote }) {
    return (
        <span
            className={cn(
                'mt-0.5 inline-flex rounded-[3px] px-1.5 text-tag',
                note.isPlayed ? 'bg-others-soft text-others-ink' : 'bg-action-soft text-action-ink',
            )}
        >
            {note.text}
        </span>
    );
}

export function AddSongLine({
    onAdd,
    noteFor,
    isPrimary = false,
}: {
    onAdd: (song: SongbookSong) => void;
    noteFor?: (song: SongbookSong) => SameSongNote | null;
    /** The page's one filled button (a set's page, agreed 2026-12-23). */
    isPrimary?: boolean;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [isWritingIn, setIsWritingIn] = useState(false);
    const { data, isFetching, isPlaceholderData } = useQuery(songSearchOptions(search));
    const songs = data?.songs ?? [];
    const writtenAs = isPlaceholderData ? null : (data?.writtenAs ?? null);
    const inputId = useId();
    const hasSearch = search.trim().length >= 2;
    const deezerSearch = useDebouncedValue(search.trim());
    const deezer = useQuery(deezerSongsOptions(deezerSearch));
    const deezerSongs = hasSearch && deezerSearch.length >= 3 ? (deezer.data?.songs ?? []) : [];
    const isDeezerDown = hasSearch && deezerSearch.length >= 3 && (deezer.isError || deezer.data?.isReachable === false);
    const addToSongbook = useAddToSongbook();

    if (!isOpen) {
        return (
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className={
                    isPrimary
                        ? 'mt-2.5 inline-flex min-h-11 items-center self-start rounded-[4px] bg-action px-4 text-body font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
                        : 'mt-2.5 flex min-h-11 w-full items-center rounded-[3px] border-[1.5px] border-dashed border-action-quiet px-3 text-body font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
                }
            >
                + Add a song
            </button>
        );
    }

    const add = (song: SongbookSong) => {
        onAdd(song);
        setSearch('');
        setIsWritingIn(false);
    };

    const addFromDeezer = (song: DeezerSong) =>
        addToSongbook.mutate(
            { title: song.title, artist: song.artist, deezer_id: song.deezer_id, duration_seconds: song.duration_seconds },
            { onSuccess: add },
        );

    if (isWritingIn) {
        return <NewSong typed={search.trim()} writtenAs={writtenAs} onAdded={add} onCancel={() => setIsWritingIn(false)} />;
    }

    return (
        <Line className="mt-2.5 border-t-0 pt-0">
            <label htmlFor={inputId} className="sr-only">
                Add a song
            </label>
            <input
                id={inputId}
                autoFocus
                value={search}
                placeholder="Type a song or artist"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => event.key === 'Escape' && setIsOpen(false)}
                className={field}
            />
            {hasSearch ? (
                <ul className="flex w-full flex-col gap-1" aria-label="Songs in the songbook" aria-busy={isFetching}>
                    {songs.map((song) => {
                        const note = noteFor?.(song) ?? null;

                        return (
                            <li key={song.id}>
                                <button type="button" className={match} onClick={() => add(song)} aria-label={`Add ${song.title} by ${song.artist}`}>
                                    <span>
                                        <span className="font-semibold">{song.title}</span> · {song.artist}
                                        <span className="block text-detail text-muted">{song.parts.join(', ')}</span>
                                        {note ? <SameSongTag note={note} /> : null}
                                    </span>
                                    <span className="text-muted">Add</span>
                                </button>
                            </li>
                        );
                    })}
                    {deezerSongs.length > 0 ? (
                        <li className="mt-1.5 flex items-center gap-1.5 text-tag text-muted">
                            <DeezerMark />
                            From Deezer
                            <span aria-hidden="true" className="flex-1 border-t border-dashed border-muted/35" />
                        </li>
                    ) : null}
                    {deezerSongs.map((song) => (
                        <li key={`deezer-${song.deezer_id}`}>
                            <button
                                type="button"
                                className={cn(match, 'disabled:opacity-45')}
                                disabled={addToSongbook.isPending}
                                onClick={() => addFromDeezer(song)}
                                aria-label={`Add ${song.title} by ${song.artist}, from Deezer`}
                            >
                                <span>
                                    <span className="font-semibold">{song.title}</span> · {song.artist}
                                    <span className="block text-detail text-muted">
                                        {[song.album, song.duration_seconds ? minutes(song.duration_seconds) : null].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                                <span className="text-muted">Add</span>
                            </button>
                        </li>
                    ))}
                    {addToSongbook.isError ? <li className="text-body text-problem">{messageOf(addToSongbook.error, "Couldn't add the song.")}</li> : null}
                    <li>
                        <button type="button" className={cn(match, 'border-dashed font-semibold text-action-ink')} onClick={() => setIsWritingIn(true)}>
                            {writtenAs ? `+ Add “${writtenAs.title}” by ${writtenAs.artist} to the songbook` : `+ Add “${search.trim()}” to the songbook`}
                        </button>
                    </li>
                    {isDeezerDown ? <li className="text-body text-muted">Couldn't reach Deezer, so only the songbook is shown.</li> : null}
                </ul>
            ) : null}
            <LineButton onClick={() => setIsOpen(false)}>Done</LineButton>
        </Line>
    );
}

/**
 * "+ Add a part" under a song: a tray of the usual parts the song hasn't got, one tap each with
 * Undo, and a box to find or write in another. Closed by tapping "+ Add a part" again.
 */
export function AddPartLine({
    songTitle,
    has,
    onAdd,
}: {
    songTitle: string;
    /** The parts the song already has, left out until you search. */
    has: string[];
    onAdd: (part: { partId: number; name: string } | { name: string }) => void;
}) {
    const { data: parts = [] } = useQuery(partsOptions());
    const [typed, setTyped] = useState('');
    const inputId = useId();
    const wanted = typed.trim().toLowerCase();
    const taken = has.map((name) => name.toLowerCase());
    const matches =
        wanted === ''
            ? parts.filter((part) => part.is_standard && !taken.includes(part.name.toLowerCase()))
            : parts.filter((part) => part.name.toLowerCase().includes(wanted));
    const exact = parts.some((part) => part.name.toLowerCase() === wanted);

    return (
        <Tray label={`Add a part to ${songTitle}`} pointAt="opener">
            <TrayRows>
                {matches.slice(0, 8).map((part) => (
                    <TrayRow
                        key={part.id}
                        mark="+"
                        tone="go"
                        title={part.name}
                        label={`Add ${part.name.toLowerCase()}`}
                        onClick={() => onAdd({ partId: part.id, name: part.name })}
                    />
                ))}
            </TrayRows>
            <label htmlFor={inputId} className="sr-only">
                Find or write in a part
            </label>
            <input id={inputId} value={typed} placeholder="Another part" onChange={(event) => setTyped(event.target.value)} className={cn(field, 'my-2')} />
            {wanted !== '' && !exact ? (
                <button type="button" className={cn(match, 'mb-2 border-dashed font-semibold text-action-ink')} onClick={() => onAdd({ name: typed.trim() })}>
                    + Write in “{typed.trim()}”
                </button>
            ) : null}
        </Tray>
    );
}

/** "+ Add a collaborator": find a member to collaborate on the set. */
export function AddHelperLine({ exclude, onAdd, onClose }: { exclude: number[]; onAdd: (person: Member) => void; onClose: () => void }) {
    const [search, setSearch] = useState('');
    const { data: people = [] } = useQuery(peopleSearchOptions(search));
    const inputId = useId();
    const found = people.filter((person) => !exclude.includes(person.id));

    return (
        <Line label="Who's collaborating on this set?" className="mt-2.5">
            <label htmlFor={inputId} className="sr-only">
                Type a member's name
            </label>
            <input id={inputId} autoFocus value={search} onChange={(event) => setSearch(event.target.value)} className={field} />
            {search.trim().length >= 2 ? (
                <ul className="flex w-full flex-col gap-1" aria-label="Members">
                    {found.map((person) => (
                        <li key={person.id}>
                            <button
                                type="button"
                                className={match}
                                onClick={() => {
                                    onAdd(person);
                                    setSearch('');
                                }}
                            >
                                <span className="font-semibold">{person.name}</span>
                                <span className="text-muted">Add</span>
                            </button>
                        </li>
                    ))}
                    {found.length === 0 ? <li className="text-body text-muted">No members called that.</li> : null}
                </ul>
            ) : null}
            <LineButton onClick={onClose}>Done</LineButton>
        </Line>
    );
}

/**
 * Hand over to…, in a set's Run by row (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/SNbh5E2kHxocPqp8MfBKFk): collaborators first, then anyone else by
 * name, then a short line to confirm, since this changes who can rename the set and choose its
 * collaborators.
 */
export function HandOverLine({
    setName,
    owner,
    collaborators,
    onHandOver,
    onClose,
}: {
    setName: string;
    owner: Member;
    collaborators: Member[];
    onHandOver: (person: Member) => void;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const [picked, setPicked] = useState<Member | null>(null);
    const { data: people = [] } = useQuery(peopleSearchOptions(search));
    const inputId = useId();
    const others = collaborators.filter((person) => person.kind !== 'you');
    const found = people.filter((person) => person.id !== owner.id && !collaborators.some((collaborator) => collaborator.id === person.id));
    const pick = (person: Member) => (
        <li key={person.id}>
            <button type="button" className={match} aria-pressed={picked?.id === person.id} onClick={() => setPicked(person)}>
                <span>
                    <span className="font-semibold">{person.name}</span>
                    {others.includes(person) ? (
                        <>
                            {' '}
                            <span className="text-muted">· collaborator</span>
                        </>
                    ) : null}
                </span>
            </button>
        </li>
    );

    if (picked !== null) {
        return (
            <div role="group" aria-label={`Hand ${setName} to ${picked.name}?`} className="line-open rounded-[4px] bg-action/8 px-3 py-2.5 text-body">
                <p className="font-semibold">
                    Hand {setName} to {picked.name}?
                </p>
                <p>{owner.kind === 'you' ? 'You stay' : `${owner.name} stays`} on as a collaborator.</p>
                {/* Like every pair: Cancel, then the filled button, at the right. */}
                <div className="mt-2 flex items-center justify-end gap-4">
                    <button type="button" onClick={onClose} className="min-h-10 px-1 font-semibold focus-visible:outline-2 focus-visible:outline-ink">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => onHandOver(picked)}
                        className="inline-flex min-h-10 items-center rounded-[4px] bg-action px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        Hand over
                    </button>
                </div>
            </div>
        );
    }

    return (
        <Line label={`Who should run ${setName}?`} className="border-t-0 pt-0">
            {others.length > 0 ? <ul className="flex w-full flex-col gap-1">{others.map(pick)}</ul> : null}
            <label htmlFor={inputId} className="sr-only">
                Find someone
            </label>
            <input id={inputId} placeholder="Find someone" value={search} onChange={(event) => setSearch(event.target.value)} className={field} />
            {search.trim().length >= 2 ? (
                <ul className="flex w-full flex-col gap-1" aria-label="Members">
                    {found.map(pick)}
                    {found.length === 0 ? <li className="text-body text-muted">No members called that.</li> : null}
                </ul>
            ) : null}
            <LineButton onClick={onClose}>Cancel</LineButton>
        </Line>
    );
}
