import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { messageOf } from './queries';
import { partsOptions, peopleSearchOptions, songSearchOptions, useAddToSongbook, type Member, type SongbookSong, type SongSearchResult } from './setQueries';

const lineButton =
    'inline-flex min-h-11 items-center rounded-[3px] border-[1.5px] border-muted/45 bg-transparent px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
export const field =
    'min-h-11 w-full rounded-[3px] border border-line bg-white/70 px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-you-ink';
export const match =
    'flex min-h-11 w-full items-center justify-between gap-3 rounded-[3px] border border-line bg-white/70 px-3 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** A line that opens under the thing you tapped, never a pop-up. */
export function Line({ label, children, className }: { label?: string; children: ReactNode; className?: string }) {
    return (
        <div className={cn('flex flex-wrap items-center gap-2 border-t border-dashed border-rule pt-2.5', className)} role="group" aria-label={label}>
            {label ? <span className="w-full text-sm font-semibold">{label}</span> : null}
            {children}
        </div>
    );
}

export function LineButton({ children, onClick, tone, label }: { children: ReactNode; onClick: () => void; tone?: 'you' | 'problem' | 'go'; label?: string }) {
    return (
        <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className={cn(
                lineButton,
                tone === 'you' && 'border-you-ink text-you-ink',
                tone === 'problem' && 'text-problem',
                tone === 'go' && 'border-action bg-action text-white',
            )}
        >
            {children}
        </button>
    );
}

export function LineLink({ href, children }: { href: string; children: ReactNode }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={lineButton}>
            {children}
            <span aria-hidden="true">&nbsp;↗</span>
        </a>
    );
}

type WrittenAs = SongSearchResult['writtenAs'];

/**
 * Writing a new song into the songbook: the song and who it's by. When the typing held both
 * ("Megadeth - Symphony of Destruction"), they start split into the two fields.
 */
function NewSong({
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
            <label htmlFor={titleId} className="w-full text-xs font-semibold text-muted">
                Song
            </label>
            <input id={titleId} value={title} onChange={(event) => setTitle(event.target.value)} className={field} />
            <label htmlFor={artistId} className="w-full text-xs font-semibold text-muted">
                Who's it by
            </label>
            <input id={artistId} autoFocus={writtenAs === null} value={artist} onChange={(event) => setArtist(event.target.value)} className={field} />
            <p className="w-full text-sm text-muted">It starts with vocals, guitar, bass and drums; change the parts on the sheet.</p>
            {addToSongbook.isError ? <p className="w-full text-sm text-problem">{messageOf(addToSongbook.error, "Couldn't add the song.")}</p> : null}
            <button
                type="button"
                disabled={title.trim() === '' || artist.trim() === '' || addToSongbook.isPending}
                onClick={() => addToSongbook.mutate({ title: title.trim(), artist: artist.trim() }, { onSuccess: onAdded })}
                className={cn(lineButton, 'border-ink bg-ink text-page disabled:opacity-45')}
            >
                Add to the songbook
            </button>
            <LineButton onClick={onCancel}>Cancel</LineButton>
        </Line>
    );
}

/**
 * "+ Add a song" at the bottom of a set you run: type to search the songbook, tap a song to write
 * it on the set with its usual parts. The line stays open for the next song.
 */
export function AddSongLine({ onAdd }: { onAdd: (song: SongbookSong) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [isWritingIn, setIsWritingIn] = useState(false);
    const { data, isFetching, isPlaceholderData } = useQuery(songSearchOptions(search));
    const songs = data?.songs ?? [];
    const writtenAs = isPlaceholderData ? null : (data?.writtenAs ?? null);
    const inputId = useId();
    const hasSearch = search.trim().length >= 2;

    if (!isOpen) {
        return (
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="mt-2.5 flex min-h-11 w-full items-center rounded-[3px] border-[1.5px] border-dashed border-action-quiet px-3 text-sm font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
                placeholder="Type a song or who it's by"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => event.key === 'Escape' && setIsOpen(false)}
                className={field}
            />
            {hasSearch ? (
                <ul className="flex w-full flex-col gap-1" aria-label="Songs in the songbook" aria-busy={isFetching}>
                    {songs.map((song) => (
                        <li key={song.id}>
                            <button type="button" className={match} onClick={() => add(song)} aria-label={`Add ${song.title} by ${song.artist}`}>
                                <span>
                                    <span className="font-semibold">{song.title}</span> · {song.artist}
                                    <span className="block text-xs text-muted">{song.parts.join(', ')}</span>
                                </span>
                                <span className="text-muted">Add</span>
                            </button>
                        </li>
                    ))}
                    <li>
                        <button type="button" className={cn(match, 'border-dashed font-semibold text-action-ink')} onClick={() => setIsWritingIn(true)}>
                            {writtenAs ? `+ Add “${writtenAs.title}” by ${writtenAs.artist} to the songbook` : `+ Add “${search.trim()}” to the songbook`}
                        </button>
                    </li>
                </ul>
            ) : null}
            <LineButton onClick={() => setIsOpen(false)}>Done</LineButton>
        </Line>
    );
}

/** "+ Add a part": common parts as one tap each; typing finds any part or writes a new one in. */
export function AddPartLine({
    songTitle,
    onAdd,
    onClose,
}: {
    songTitle: string;
    onAdd: (part: { partId: number; name: string } | { name: string }) => void;
    onClose: () => void;
}) {
    const { data: parts = [] } = useQuery(partsOptions());
    const [typed, setTyped] = useState('');
    const inputId = useId();
    const wanted = typed.trim().toLowerCase();
    const matches = wanted === '' ? parts.filter((part) => part.is_standard) : parts.filter((part) => part.name.toLowerCase().includes(wanted));
    const exact = parts.some((part) => part.name.toLowerCase() === wanted);

    return (
        <Line label={`Add a part to ${songTitle}`}>
            {matches.slice(0, 8).map((part) => (
                <LineButton key={part.id} tone="you" onClick={() => onAdd({ partId: part.id, name: part.name })}>
                    {part.name}
                </LineButton>
            ))}
            <label htmlFor={inputId} className="sr-only">
                Find or write in a part
            </label>
            <input id={inputId} value={typed} placeholder="Another part" onChange={(event) => setTyped(event.target.value)} className={field} />
            {wanted !== '' && !exact ? (
                <button type="button" className={cn(match, 'border-dashed font-semibold text-action-ink')} onClick={() => onAdd({ name: typed.trim() })}>
                    + Write in “{typed.trim()}”
                </button>
            ) : null}
            <LineButton onClick={onClose}>Close</LineButton>
        </Line>
    );
}

/** "+ Run it with someone": find a member to help run the set. */
export function AddHelperLine({ exclude, onAdd, onClose }: { exclude: number[]; onAdd: (person: Member) => void; onClose: () => void }) {
    const [search, setSearch] = useState('');
    const { data: people = [] } = useQuery(peopleSearchOptions(search));
    const inputId = useId();
    const found = people.filter((person) => !exclude.includes(person.id));

    return (
        <Line label="Who's helping run this set?" className="mt-2.5">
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
                    {found.length === 0 ? <li className="text-sm text-muted">No members called that.</li> : null}
                </ul>
            ) : null}
            <LineButton onClick={onClose}>Done</LineButton>
        </Line>
    );
}
