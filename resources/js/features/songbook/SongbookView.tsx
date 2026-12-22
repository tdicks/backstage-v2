import { CheckIcon, MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { Placeholder, useFadeInAfterLoading } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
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
import { listInWords } from '@/lib/words';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useRestoreScroll } from '@/lib/useRestoreScroll';
import {
    songbookListOptions,
    songbookPageKeys,
    useSayICanPlay,
    type SongbookCounts,
    type SongbookSong,
    type SongbookTab,
    type SongbookTonight,
    type SongPart,
} from './queries';

const tabs: { tab: SongbookTab; label: string }[] = [
    { tab: 'all', label: 'All' },
    { tab: 'tonight', label: 'Here tonight' },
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
export function SongbookView({ tab, search, onChange }: { tab: SongbookTab; search: string; onChange: (next: { tab: SongbookTab; search: string }) => void }) {
    const [typed, setTyped] = useState(search);
    // The lookup waits for typing to pause; the address follows every key, so opening a song
    // straight after typing still comes back to the same search.
    const settledSearch = useDebouncedValue(typed.trim());
    const type = (next: string) => {
        setTyped(next);
        onChange({ tab, search: next.trim() });
    };

    const setTab = (next: SongbookTab) => onChange({ tab: next, search });
    const list = useInfiniteQuery(songbookListOptions(tab, settledSearch));
    const songs = list.data?.pages.flatMap((page) => page.songs) ?? [];
    useRestoreScroll(list.isSuccess);
    const songsFadeIn = useFadeInAfterLoading(list.isPending);
    const counts: SongbookCounts | undefined = list.data?.pages[0]?.counts;
    const tonight = list.data?.pages[0]?.tonight ?? null;

    return (
        <section className="flex flex-col gap-3">
            <h1 className="font-display text-3xl font-bold text-desk-ink">Songbook</h1>
            <label className="flex min-h-12 items-center gap-2 rounded-[4px] bg-surface px-3 text-ink focus-within:outline-2 focus-within:outline-you-ink">
                <MagnifyingGlassIcon className="size-5 text-muted" aria-hidden="true" />
                <span className="sr-only">Find a song</span>
                <input
                    value={typed}
                    onChange={(event) => type(event.target.value)}
                    placeholder="Find a song or artist"
                    className="min-h-11 w-full bg-transparent text-base outline-none placeholder:text-muted"
                />
            </label>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Songbook">
                {tabs
                    .filter((each) => (each.tab !== 'suggested' && each.tab !== 'tonight') || (counts?.[each.tab] ?? null) !== null)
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
                            {counts ? <span className="opacity-65">{counts[each.tab] ?? 0}</span> : null}
                        </button>
                    ))}
            </div>
            {/* A card per song, with a gap between (agreed 2026-12-20). */}
            {list.isPending ? <Placeholder label="Opening the songbook" rows={4} shape="card" /> : null}
            {list.isSuccess && songs.length === 0 ? (
                <p className="paper rounded-[4px] px-4 py-4 text-sm text-muted">
                    {settledSearch !== ''
                        ? 'Nothing in the songbook matches.'
                        : tab === 'yours'
                          ? "Say what you can play on a song's page and it shows here."
                          : 'Nothing here yet.'}
                </p>
            ) : null}
            {tab === 'tonight' && tonight !== null && songs.length > 0 ? (
                <p className="text-[13px] text-desk-muted">
                    Songs the {tonight.people === 1 ? 'one person' : `${tonight.people} people`} {tonight.counting === 'here' ? 'here' : 'going'} tonight can
                    play, most first. Counts are people {tonight.counting === 'here' ? 'here' : 'going'}.
                </p>
            ) : null}
            <ul aria-label="Songs" className={cn('flex flex-col gap-2', songsFadeIn)}>
                {songs.map((song) => (
                    <SongRow key={song.id} song={song} isSuggestedTab={tab === 'suggested'} tonight={tab === 'tonight' ? tonight : null} />
                ))}
            </ul>
            {list.hasNextPage ? (
                <button
                    type="button"
                    onClick={() => void list.fetchNextPage()}
                    disabled={list.isFetchingNextPage}
                    className={cn(lineButton, 'self-start border-desk-muted/45 text-desk-ink')}
                >
                    Show more
                </button>
            ) : null}
            {settledSearch.length >= 2 && tab === 'all' ? (
                <div className="paper rounded-[4px] px-4 py-1">
                    <AddToSongbook typed={settledSearch} />
                </div>
            ) : null}
        </section>
    );
}

/**
 * One song: the title opens its page; under it a badge per part with how many can play it
 * (amber nobody, green someone, blue with a tick when you can). Tapping a badge says you can, or
 * can't, play that part, with Undo. On the Here tonight tab counts are of people at the jam.
 */
function SongRow({ song, isSuggestedTab, tonight }: { song: SongbookSong; isSuggestedTab: boolean; tonight: SongbookTonight | null }) {
    const say = useSayICanPlay();
    const { offerUndo, tell } = useUndo();
    const who = tonight === null ? '' : tonight.counting === 'here' ? ' here' : ' going';

    const toggle = (part: SongPart) => {
        const yours = song.parts.filter((each) => each.is_yours).map((each) => each.id);
        const canPlay = !part.is_yours;
        const words = `${song.title} on ${part.name.toLowerCase()}`;

        say.mutate(
            { songId: song.id, partIds: canPlay ? [...yours, part.id] : yours.filter((id) => id !== part.id), partId: part.id, canPlay },
            {
                onSuccess: () =>
                    offerUndo({
                        message: canPlay ? `You can play ${words}` : `You can't play ${words}`,
                        onUndo: () =>
                            say.mutate(
                                { songId: song.id, partIds: yours, partId: part.id, canPlay: !canPlay },
                                { onError: (problem) => tell(messageOf(problem, "Couldn't undo that.")) },
                            ),
                    }),
                onError: (problem) => tell(messageOf(problem, "Couldn't save that.")),
            },
        );
    };

    const gaps = song.parts.filter((part) => part.can_play === 0).map((part) => part.name.toLowerCase());

    return (
        <li className="paper rounded-[4px] px-4 py-3 shadow-(--note-shadow)">
            <Link
                to="/songbook/$songId"
                params={{ songId: song.id }}
                state={cameFrom('Songbook')}
                className="block leading-snug focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 font-semibold">{song.title}</span>
                    {song.is_standard ? (
                        <span className="flex-none pt-0.5">
                            <StandardBadge />
                        </span>
                    ) : null}
                </span>
                <span className="block text-[13px] text-muted">
                    {song.artist} · {playedSay(song.played_count, song.last_played_at)}
                </span>
            </Link>
            {song.parts.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-2" role="group" aria-label={`Parts on ${song.title}`}>
                    {song.parts.map((part) => (
                        <button
                            key={part.id}
                            type="button"
                            aria-pressed={part.is_yours}
                            aria-label={`${part.name}: ${part.can_play}${who} can play this`}
                            onClick={() => toggle(part)}
                            className={cn(
                                // A small badge with a taller tap target around it.
                                "relative inline-flex min-h-6 items-center gap-1 rounded-full px-2 text-xs font-semibold after:absolute after:-inset-y-2 after:inset-x-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                                part.is_yours
                                    ? 'bg-you-soft text-you-ink'
                                    : part.can_play === 0
                                      ? 'bg-action-soft text-action-ink'
                                      : 'bg-others-soft text-others-ink',
                            )}
                        >
                            {part.is_yours ? <CheckIcon className="size-3.5" aria-hidden="true" /> : null}
                            {part.short_name ?? part.name}
                            <span className="font-bold opacity-75">{part.can_play}</span>
                        </button>
                    ))}
                </div>
            ) : null}
            <p className="mt-1 text-[13px] text-muted">
                {tonight !== null ? (
                    <>
                        <b className="font-semibold text-live">
                            {song.can_play}
                            {who} know this song
                        </b>
                        {' · '}
                        {gaps.length === 0 ? (
                            <span className="font-semibold text-live">full band</span>
                        ) : (
                            <span className="font-semibold text-action-ink">needs {listInWords(gaps)}</span>
                        )}
                    </>
                ) : song.can_play > 0 ? (
                    `${song.can_play} know this song`
                ) : (
                    'Nobody knows this song yet'
                )}
            </p>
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
    const open = (song: { id: number }) => void navigate({ to: '/songbook/$songId', params: { songId: song.id }, state: cameFrom('Songbook') });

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
