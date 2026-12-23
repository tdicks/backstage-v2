import { ChevronDownIcon, ChevronRightIcon, MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { Placeholder, useFadeInAfterLoading } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { messageOf } from '@/features/sheet/queries';
import { DeezerMark, match, minutes, NewSong } from '@/features/sheet/SetLines';
import { deezerSongsOptions, songSearchOptions, useAddToSongbook, type DeezerSong } from '@/features/sheet/setQueries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { listInWords } from '@/lib/words';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useRestoreScroll } from '@/lib/useRestoreScroll';
import {
    songbookListOptions,
    songbookPageKeys,
    type SongbookCounts,
    type SongbookLetter,
    type SongbookOrder,
    type SongbookSong,
    type SongbookTab,
    type SongbookTonight,
} from './queries';

const tabs: { tab: SongbookTab; label: string }[] = [
    { tab: 'all', label: 'All' },
    { tab: 'tonight', label: 'Here tonight' },
    { tab: 'standards', label: 'Standards' },
    { tab: 'suggested', label: 'Suggested' },
    { tab: 'yours', label: 'You can play' },
];

const orders: { order: SongbookOrder; label: string }[] = [
    { order: 'az', label: 'A–Z' },
    { order: 'artist', label: 'Artist' },
    { order: 'played', label: 'Top performed' },
    { order: 'known', label: 'Best known' },
];

const lineButton =
    'inline-flex min-h-11 items-center rounded-[3px] border-[1.5px] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** "Performed 3 times", "Performed once", or "Never performed": how often a song was played at our jams. */
export function performedSay(count: number): string {
    return count === 0 ? 'Never performed' : count === 1 ? 'Performed once' : `Performed ${count} times`;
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
 * Songbook (calmer style, agreed 2026-12-23, mock-up https://claude.ai/artifact/HqTMqjzVVNR7UPAicuZxRG):
 * the chips choose which songs, and a small "A–Z ▾" beside the count chooses their order. Songs
 * sit as rows on a card per letter (A–Z), per artist (Artist), or one card (the counted orders),
 * with a letter rail for the lettered orders. Search by song or who it's by; under the matches
 * come Deezer's and "+ Add “x” to the songbook", so a song isn't added twice. Admins answer
 * suggested standards straight from the Suggested tab.
 */
export function SongbookView({
    tab,
    search,
    order = 'az',
    onChange,
}: {
    tab: SongbookTab;
    search: string;
    order?: SongbookOrder;
    onChange: (next: { tab: SongbookTab; search: string; order: SongbookOrder }) => void;
}) {
    const [typed, setTyped] = useState(search);
    const [isChoosingOrder, setIsChoosingOrder] = useState(false);
    // The lookup waits for typing to pause; the address follows every key, so opening a song
    // straight after typing still comes back to the same search.
    const settledSearch = useDebouncedValue(typed.trim());
    const type = (next: string) => {
        setTyped(next);
        onChange({ tab, search: next.trim(), order });
    };

    const setTab = (next: SongbookTab) => onChange({ tab: next, search, order });
    const setOrder = (next: SongbookOrder) => {
        setIsChoosingOrder(false);
        onChange({ tab, search, order: next });
    };
    const list = useInfiniteQuery(songbookListOptions(tab, settledSearch, order));
    const songs = list.data?.pages.flatMap((page) => page.songs) ?? [];
    useRestoreScroll(list.isSuccess);
    const songsFadeIn = useFadeInAfterLoading(list.isPending);
    const firstPage = list.data?.pages[0];
    const counts: SongbookCounts | undefined = firstPage?.counts;
    const tonight = firstPage?.tonight ?? null;
    const letters = firstPage?.letters ?? [];
    const orderLabel = orders.find((each) => each.order === order)?.label ?? 'A–Z';

    /** The letter being jumped to, until its heading is on the page and scrolled to. */
    const [jumpingTo, setJumpingTo] = useState<string | null>(null);

    // Scroll once the heading is drawn: the rows can land a few frames after their page loads.
    useEffect(() => {
        if (jumpingTo === null) {
            return;
        }

        const heading = document.getElementById(letterId(jumpingTo));
        if (heading !== null) {
            heading.scrollIntoView({ block: 'start' });
            setJumpingTo(null);
        }
    }, [jumpingTo, songs.length]);

    /** Loads the pages up to the one a letter starts on, then scrolls to its heading. */
    const jumpTo = async ({ letter, page }: SongbookLetter) => {
        let loaded = list.data?.pages.length ?? 0;

        while (loaded < page) {
            const result = await list.fetchNextPage();
            loaded = result.data?.pages.length ?? page;
            if (!result.hasNextPage) {
                break;
            }
        }

        setJumpingTo(letter);
    };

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
            <div className="-mt-1 flex min-h-9 items-center justify-between gap-3 px-0.5 text-[13px] text-desk-ink">
                <span className="text-desk-muted">{firstPage ? (firstPage.total === 1 ? '1 song' : `${firstPage.total} songs`) : null}</span>
                <button
                    type="button"
                    aria-expanded={isChoosingOrder}
                    aria-label={`Order: ${orderLabel}`}
                    onClick={() => setIsChoosingOrder((open) => !open)}
                    className={cn(
                        'inline-flex min-h-9 items-center gap-0.5 font-semibold underline decoration-desk-ink/45 underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink',
                        isChoosingOrder && 'no-underline',
                    )}
                >
                    {orderLabel}
                    <ChevronDownIcon className={cn('size-4 transition-transform', isChoosingOrder && 'rotate-180')} aria-hidden="true" />
                </button>
            </div>
            {isChoosingOrder ? (
                <div role="group" aria-label="Order" className="paper line-open -mt-1 flex flex-wrap gap-x-3 rounded-[4px] px-3 text-[13.5px]">
                    {orders.map((each) => (
                        <button
                            key={each.order}
                            type="button"
                            aria-pressed={order === each.order}
                            onClick={() => setOrder(each.order)}
                            className={cn(
                                'min-h-10 font-semibold focus-visible:outline-2 focus-visible:outline-ink',
                                order === each.order ? 'text-ink shadow-[inset_0_-2px_0_var(--color-ink)]' : 'text-muted',
                            )}
                        >
                            {each.label}
                        </button>
                    ))}
                </div>
            ) : null}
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
                <p className="-mt-1 px-0.5 text-[13px] text-desk-muted">
                    Counting the {tonight.people === 1 ? 'one person' : `${tonight.people} people`} {tonight.counting === 'here' ? 'here' : 'going'}.
                </p>
            ) : null}
            {songs.length > 0 ? (
                <div className={cn('relative', letters.length > 0 && 'pr-5', songsFadeIn)}>
                    <div className="flex flex-col">
                        {groupsOf(songs, order).map((group) => (
                            <div key={group.key} className="flex flex-col">
                                {group.heading}
                                <ul aria-label={group.label} className="paper rounded-[4px] px-3.5">
                                    {group.songs.map((song) => (
                                        <SongRow
                                            key={song.id}
                                            song={song}
                                            order={order}
                                            isSuggestedTab={tab === 'suggested'}
                                            tonight={tab === 'tonight' ? tonight : null}
                                        />
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                    {letters.length > 0 ? (
                        <nav aria-label="Jump to a letter" className="absolute inset-y-0 right-0 w-4">
                            <ul className="sticky top-4 flex flex-col items-center text-[10px] font-semibold text-desk-ink/60">
                                {letters.map((each) => (
                                    <li key={each.letter}>
                                        <button
                                            type="button"
                                            aria-label={`Jump to ${each.letter}`}
                                            onClick={() => void jumpTo(each)}
                                            className="flex min-h-[1.15rem] w-4 items-center justify-center focus-visible:outline-2 focus-visible:outline-desk-ink"
                                        >
                                            {each.letter}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ) : null}
                </div>
            ) : null}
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

const letterId = (letter: string): string => `songbook-letter-${letter === '#' ? 'other' : letter}`;

type SongGroup = { key: string; label: string; heading: ReactNode; songs: SongbookSong[] };

/**
 * The cards the list is made of: one per letter in A–Z, one per artist in Artist (the first
 * artist of each letter carries the letter's anchor), and a single card for the counted orders.
 */
function groupsOf(songs: SongbookSong[], order: SongbookOrder): SongGroup[] {
    if (order !== 'az' && order !== 'artist') {
        return [{ key: 'all', label: 'Songs', heading: null, songs }];
    }

    const groups: SongGroup[] = [];
    const anchored = new Set<string>();
    const headingClass = 'mx-0.5 mt-3.5 mb-1.5 scroll-mt-4 text-[12.5px] font-semibold text-desk-ink/75 first:mt-0';

    for (const song of songs) {
        const letter = song.sort_letter ?? '#';
        const key = order === 'az' ? letter : `${letter}:${song.artist}`;
        const last = groups.at(-1);

        if (last?.key === key) {
            last.songs.push(song);
            continue;
        }

        const id = anchored.has(letter) ? undefined : letterId(letter);
        anchored.add(letter);
        const count = song.artist_song_count ?? 1;
        groups.push({
            key,
            label: order === 'az' ? `Songs under ${letter}` : `Songs by ${song.artist}`,
            heading:
                order === 'az' ? (
                    <h2 id={id} className={headingClass}>
                        {letter}
                    </h2>
                ) : (
                    <h2 id={id} className={headingClass}>
                        {song.artist} <span className="ml-1 font-normal opacity-85">{count === 1 ? '1 song' : `${count} songs`}</span>
                    </h2>
                ),
            songs: [song],
        });
    }

    return groups;
}

/**
 * One song (calmer style): title with a quiet ★ Standard, the artist (left out under an artist's
 * heading), then "Performed 6 times · 7 know this" with the figure the list is sorted by in ink;
 * on Here tonight, "9 here know this · full band" or "needs drums". Last, on its own line and only
 * when it applies, "✓ You play bass and vocals" in your colour. Saying what you play is on the
 * song's page (the badges left the list 2026-12-23).
 */
function SongRow({
    song,
    order,
    isSuggestedTab,
    tonight,
}: {
    song: SongbookSong;
    order: SongbookOrder;
    isSuggestedTab: boolean;
    tonight: SongbookTonight | null;
}) {
    const sortedBy = (isSorted: boolean, words: string) => (isSorted ? <span className="font-semibold text-ink">{words}</span> : words);
    const know = (who: string) => (song.can_play === 0 ? `nobody${who} knows this` : `${song.can_play}${who} know this`);
    const gaps = song.parts.filter((part) => part.can_play === 0).map((part) => part.name.toLowerCase());
    const figures =
        tonight !== null ? (
            <>
                <span className="font-semibold text-ink">{capitalised(know(tonight.counting === 'here' ? ' here' : ' going'))}</span>
                {' · '}
                {gaps.length === 0 ? (
                    <span className="font-semibold text-live">full band</span>
                ) : (
                    <span className="font-semibold text-action-ink">needs {listInWords(gaps)}</span>
                )}
            </>
        ) : (
            <>
                {sortedBy(order === 'played', performedSay(song.played_count))}
                {' · '}
                {sortedBy(order === 'known', know(''))}
            </>
        );

    return (
        <li className="border-b border-rule last:border-b-0">
            <Link
                to="/songbook/$songId"
                params={{ songId: song.id }}
                state={cameFrom('Songbook')}
                className="flex items-center gap-2.5 py-2.5 focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="min-w-0 flex-1 leading-snug">
                    <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 text-[15px] font-semibold">{song.title}</span>
                        {song.is_standard ? <QuietStandard /> : null}
                    </span>
                    {order === 'artist' ? null : <span className="block text-[13px] text-muted">{song.artist}</span>}
                    <span className="block text-[13px] text-muted">{figures}</span>
                    {song.your_parts.length > 0 ? (
                        <span className="block text-[13px] font-semibold text-you-ink">
                            ✓ You play {listInWords(song.your_parts.map((part) => part.toLowerCase()))}
                        </span>
                    ) : null}
                </span>
                <ChevronRightIcon className="size-[18px] flex-none text-muted/70" aria-hidden="true" />
            </Link>
            {isSuggestedTab && song.suggestion ? (
                <div className="pb-2.5">
                    {suggestedBy(song.suggestion)}
                    <SuggestionAnswers song={song} />
                </div>
            ) : null}
        </li>
    );
}

const capitalised = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** A standard in a list row: a quiet ★ and the word, where the bordered badge would be too loud. */
function QuietStandard() {
    return (
        <span className="flex-none text-xs text-muted">
            <span className="text-action-ink" aria-hidden="true">
                ★{' '}
            </span>
            Standard
        </span>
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
