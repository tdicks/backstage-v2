import { MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import { messageOf } from '@/features/sheet/queries';
import { DeezerMark, match, minutes, NewSong } from '@/features/sheet/SetLines';
import { deezerSongsOptions, songSearchOptions, useAddToSongbook, type DeezerSong } from '@/features/sheet/setQueries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { songbookListOptions, songbookPageKeys, type SongbookCounts, type SongbookSong, type SongbookTab } from './queries';

const tabs: { tab: SongbookTab; label: string }[] = [
    { tab: 'all', label: 'All' },
    { tab: 'standards', label: 'Standards' },
    { tab: 'suggested', label: 'Suggested' },
    { tab: 'yours', label: 'You can play' },
];

const lineButton =
    'inline-flex min-h-11 items-center rounded-[3px] border-[1.5px] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** "Played 3 times · last Fri 14 Nov", or "Never played". */
export function playedSay(count: number, lastPlayedAt: string | null): string {
    if (count === 0) {
        return 'Never played';
    }

    const times = count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`;

    return lastPlayedAt === null ? `Played ${times}` : `Played ${times} · last ${jamDate(lastPlayedAt.slice(0, 10))}`;
}

/** "Suggested by Priya and Sam", from the people and/or Backstage. */
function suggestedBy(suggestion: NonNullable<SongbookSong['suggestion']>) {
    const people = suggestion.by.length === 0 ? null : `Suggested by ${new Intl.ListFormat('en-GB').format(suggestion.by)}`;

    return (
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
            {people}
            {suggestion.by_backstage ? (
                <>
                    <span className="rounded-[3px] bg-hint-soft px-1.5 text-[11px] font-semibold text-hint-ink">Backstage</span>
                    {suggestion.reason}
                </>
            ) : null}
        </span>
    );
}

export function StandardBadge() {
    return <span className="rounded-[3px] border border-action-quiet px-1.5 text-[11px] font-semibold text-action-ink">Standard</span>;
}

/**
 * Songbook: every song, standards first. Search by song or who it's by; under the matches come
 * Deezer's and "+ Add “x” to the songbook", so a song isn't added twice. Admins answer suggested
 * standards straight from the Suggested tab.
 */
export function SongbookView() {
    const [tab, setTab] = useState<SongbookTab>('all');
    const [typed, setTyped] = useState('');
    const search = useDebouncedValue(typed.trim());
    const list = useInfiniteQuery(songbookListOptions(tab, search));
    const songs = list.data?.pages.flatMap((page) => page.songs) ?? [];
    const counts: SongbookCounts | undefined = list.data?.pages[0]?.counts;

    return (
        <section className="flex flex-col gap-3">
            <h1 className="font-display text-3xl font-bold text-desk-ink">Songbook</h1>
            <label className="flex min-h-12 items-center gap-2 rounded-[4px] bg-surface px-3 text-ink focus-within:outline-2 focus-within:outline-you-ink">
                <MagnifyingGlassIcon className="size-5 text-muted" aria-hidden="true" />
                <span className="sr-only">Find a song</span>
                <input
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    placeholder="Find a song or who it's by"
                    className="min-h-11 w-full bg-transparent text-base outline-none placeholder:text-muted"
                />
            </label>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Songbook">
                {tabs
                    .filter((each) => each.tab !== 'suggested' || (counts?.suggested ?? null) !== null)
                    .map((each) => (
                        <button
                            key={each.tab}
                            type="button"
                            role="tab"
                            aria-selected={tab === each.tab}
                            onClick={() => setTab(each.tab)}
                            className={cn(
                                'inline-flex min-h-10 flex-none items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-desk-ink',
                                tab === each.tab ? 'border-surface bg-surface text-ink' : 'border-desk-muted/45 text-desk-ink',
                            )}
                        >
                            {each.label}
                            {counts ? <span className="opacity-65">{counts[each.tab]}</span> : null}
                        </button>
                    ))}
            </div>
            <div className="paper rounded-[4px] px-4 py-1">
                {list.isPending ? <p className="py-4 text-sm text-muted">Opening the songbook…</p> : null}
                {list.isSuccess && songs.length === 0 ? (
                    <p className="py-4 text-sm text-muted">
                        {search !== ''
                            ? 'Nothing in the songbook matches.'
                            : tab === 'yours'
                              ? "Say what you can play on a song's page and it shows here."
                              : 'Nothing here yet.'}
                    </p>
                ) : null}
                <ul aria-label="Songs">
                    {songs.map((song) => (
                        <SongRow key={song.id} song={song} isSuggestedTab={tab === 'suggested'} />
                    ))}
                </ul>
                {list.hasNextPage ? (
                    <button
                        type="button"
                        onClick={() => void list.fetchNextPage()}
                        disabled={list.isFetchingNextPage}
                        className={cn(lineButton, 'my-2 border-muted/45')}
                    >
                        Show more
                    </button>
                ) : null}
                {search.length >= 2 && tab === 'all' ? <AddToSongbook typed={search} /> : null}
            </div>
        </section>
    );
}

function SongRow({ song, isSuggestedTab }: { song: SongbookSong; isSuggestedTab: boolean }) {
    return (
        <li className="border-t border-rule py-2 first:border-t-0">
            <Link
                to="/songbook/$songId"
                params={{ songId: song.id }}
                className="flex min-h-11 items-center gap-3 focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="min-w-0 flex-1 leading-snug">
                    <span className="flex flex-wrap items-center gap-x-2">
                        <span className="font-semibold">{song.title}</span>
                        {song.is_standard ? <StandardBadge /> : null}
                    </span>
                    <span className="block text-[13px] text-muted">
                        {song.artist} · {playedSay(song.played_count, song.last_played_at)}
                    </span>
                </span>
                {song.your_parts.length > 0 ? (
                    <span className="flex-none rounded-full bg-you-soft px-2.5 py-0.5 text-xs font-semibold text-you-ink">{song.your_parts.join(', ')}</span>
                ) : null}
            </Link>
            {isSuggestedTab && song.suggestion ? (
                <>
                    {suggestedBy(song.suggestion)}
                    <SuggestionAnswers song={song} />
                </>
            ) : null}
        </li>
    );
}

/** An admin's answer on the Suggested tab, with Undo. */
function SuggestionAnswers({ song }: { song: SongbookSong }) {
    const queryClient = useQueryClient();
    const { offerUndo, tell } = useUndo();

    const send = async (write: 'standard' | 'not-standard' | 'not-now' | 'reopen') => {
        await ensureCsrfCookie();
        const path = { params: { path: { song: song.id } } };
        const requests = {
            standard: () => api.PUT('/songs/{song}/standard', path),
            'not-standard': () => api.DELETE('/songs/{song}/standard', path),
            'not-now': () => api.POST('/songs/{song}/suggestions/not-now', path),
            reopen: () => api.POST('/songs/{song}/suggestions/reopen', path),
        };
        unwrap(await requests[write]());
        await queryClient.invalidateQueries({ queryKey: songbookPageKeys.all() });
    };

    const answer = (accept: boolean) =>
        send(accept ? 'standard' : 'not-now').then(
            () =>
                offerUndo({
                    message: accept ? `${song.title} is a standard` : `Not now for ${song.title}`,
                    onUndo: () => void send(accept ? 'not-standard' : 'reopen'),
                }),
            (error: unknown) => tell(messageOf(error, "Couldn't answer that.")),
        );

    return (
        <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void answer(true)} className={cn(lineButton, 'border-dashed border-action-quiet text-action-ink')}>
                Mark as a standard
            </button>
            <button type="button" onClick={() => void answer(false)} className={cn(lineButton, 'border-muted/45')}>
                Not now
            </button>
        </div>
    );
}

/** Under the matches: Deezer's songs the songbook doesn't have, and writing a new one in. */
function AddToSongbook({ typed }: { typed: string }) {
    const navigate = useNavigate();
    const [isWritingIn, setIsWritingIn] = useState(false);
    const writtenAs = useQuery(songSearchOptions(typed)).data?.writtenAs ?? null;
    const deezer = useQuery(deezerSongsOptions(typed));
    const deezerSongs = typed.length >= 3 ? (deezer.data?.songs ?? []) : [];
    const addToSongbook = useAddToSongbook();
    const open = (song: { id: number }) => void navigate({ to: '/songbook/$songId', params: { songId: song.id } });

    if (isWritingIn) {
        return (
            <div className="border-t border-rule pb-2">
                <NewSong typed={typed} writtenAs={writtenAs} onAdded={open} onCancel={() => setIsWritingIn(false)} />
            </div>
        );
    }

    const addFromDeezer = (song: DeezerSong) =>
        addToSongbook.mutate(
            { title: song.title, artist: song.artist, deezer_id: song.deezer_id, duration_seconds: song.duration_seconds },
            { onSuccess: open },
        );

    return (
        <ul className="flex flex-col gap-1 border-t border-rule py-2" aria-label="Not in the songbook yet">
            {deezerSongs.length > 0 ? (
                <li className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <DeezerMark />
                    From Deezer
                </li>
            ) : null}
            {deezerSongs.map((song) => (
                <li key={song.deezer_id}>
                    <button
                        type="button"
                        className={cn(match, 'disabled:opacity-45')}
                        disabled={addToSongbook.isPending}
                        onClick={() => addFromDeezer(song)}
                        aria-label={`Add ${song.title} by ${song.artist} to the songbook, from Deezer`}
                    >
                        <span>
                            <span className="font-semibold">{song.title}</span> · {song.artist}
                            <span className="block text-xs text-muted">
                                {[song.album, song.duration_seconds ? minutes(song.duration_seconds) : null].filter(Boolean).join(' · ')}
                            </span>
                        </span>
                        <span className="text-muted">Add</span>
                    </button>
                </li>
            ))}
            {addToSongbook.isError ? <li className="text-sm text-problem">{messageOf(addToSongbook.error, "Couldn't add the song.")}</li> : null}
            <li>
                <button type="button" className={cn(match, 'border-dashed font-semibold text-action-ink')} onClick={() => setIsWritingIn(true)}>
                    {writtenAs ? `+ Add “${writtenAs.title}” by ${writtenAs.artist} to the songbook` : `+ Add “${typed}” to the songbook`}
                </button>
            </li>
        </ul>
    );
}
