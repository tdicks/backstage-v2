import { CalendarDaysIcon, ClockIcon, MagnifyingGlassIcon, MusicalNoteIcon, QueueListIcon } from '@heroicons/react/20/solid';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FilterPills } from '@/components/FilterPills';
import { initialsOf } from '@/components/PersonChip';
import { rowList, rowTap, RowSign, RowWords } from '@/components/Row';
import { jamDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { searchQueryOptions, type SearchKind, type SearchResults } from './queries';

/** How many of each kind show under All; choosing a kind shows the rest. */
export const SHOWN_PER_KIND = 3;
const RECENT_KEY = 'backstage.search.recent';
const RECENT_KEPT = 5;
const KIND_NAMES: Record<SearchKind, string> = { songs: 'Songs', people: 'People', sets: 'Sets', jams: 'Jams' };

/** Your last few searches, on this phone only. */
export function recentSearches(): string[] {
    try {
        const kept = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;

        return Array.isArray(kept) ? kept.filter((item): item is string => typeof item === 'string').slice(0, RECENT_KEPT) : [];
    } catch {
        return [];
    }
}

function remember(typed: string) {
    const text = typed.trim();

    if (text.length < 2) {
        return;
    }

    const kept = [text, ...recentSearches().filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, RECENT_KEPT);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(kept));
}

/** The field near the top of Home: it looks like a field, and opens Search everything. */
export function SearchEverythingField({ onOpen }: { onOpen: () => void }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="flex min-h-12 w-full items-center gap-2 rounded-[4px] bg-surface px-3 text-left text-input text-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
        >
            <MagnifyingGlassIcon className="size-5" aria-hidden="true" />
            Search everything
        </button>
    );
}

/** Underlines where what you typed is in a name, when it's there as typed. */
function Marked({ text, typed }: { text: string; typed: string }) {
    const at = text.toLowerCase().indexOf(typed.trim().toLowerCase());

    if (at < 0 || typed.trim() === '') {
        return <>{text}</>;
    }

    const end = at + typed.trim().length;

    return (
        <>
            {text.slice(0, at)}
            <mark className="bg-transparent font-extrabold text-inherit underline decoration-action-soft decoration-2 underline-offset-3">
                {text.slice(at, end)}
            </mark>
            {text.slice(end)}
        </>
    );
}

function Sign({ children }: { children: ReactNode }) {
    return <span className="grid size-8 flex-none place-items-center rounded-full bg-rule text-muted">{children}</span>;
}

const joined = (words: (string | null | undefined | false)[]) => words.filter(Boolean).join(' · ');

type Person = SearchResults['people'][number];

/** A person unfolds in place (agreed 2026-12-26) until person cards come with the people directory. */
function PersonRow({ person, typed, onGo }: { person: Person; typed: string; onGo: () => void }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <li>
            <button type="button" className={cn(rowTap, 'px-3')} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
                <span className="grid size-8 flex-none place-items-center rounded-full bg-others text-tag font-bold text-white" aria-hidden="true">
                    {initialsOf(person.name)}
                </span>
                <RowWords
                    title={<Marked text={person.is_you ? `${person.name} (you)` : person.name} typed={typed} />}
                    detail={person.parts.join(', ') || undefined}
                />
                <RowSign kind="open" isOpen={isOpen} />
            </button>
            {isOpen ? (
                <div className="border-t border-rule bg-page px-3 py-2.5 pl-14 text-detail">
                    {person.sets.length === 0 ? (
                        <p className="text-muted">Not on any sets coming up.</p>
                    ) : (
                        <ul className="flex flex-col gap-1.5">
                            {person.sets.map((set) => (
                                <li key={set.id}>
                                    <Link
                                        to="/sets/$setId"
                                        params={{ setId: set.id }}
                                        replace
                                        onClick={onGo}
                                        className="font-semibold underline underline-offset-3"
                                    >
                                        {set.name}
                                    </Link>
                                    <span className="text-muted">
                                        {' · '}
                                        {joined([
                                            set.role === 'runs' ? 'runs it' : set.role === 'helps' ? 'helps run it' : null,
                                            set.parts
                                                .map((each) => `${each.part.toLowerCase()} on ${each.songs} ${each.songs === 1 ? 'song' : 'songs'}`)
                                                .join(', '),
                                            `${set.jam}, ${jamDate(set.starts_on)}`,
                                        ])}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : null}
        </li>
    );
}

function Results({
    results,
    typed,
    kind,
    onKind,
    onGo,
}: {
    results: SearchResults;
    typed: string;
    kind: SearchKind | 'all';
    onKind: (kind: SearchKind) => void;
    onGo: () => void;
}) {
    const kinds = kind === 'all' ? results.order : [kind];
    const shown = <T,>(items: T[]) => (kind === 'all' ? items.slice(0, SHOWN_PER_KIND) : items);
    const pageRow = cn(rowTap, 'px-3');

    const groups: Record<SearchKind, () => ReactNode> = {
        songs: () =>
            shown(results.songs).map((song) => (
                <li key={song.id}>
                    <Link to="/songbook/$songId" params={{ songId: song.id }} replace onClick={onGo} className={pageRow}>
                        <Sign>
                            <MusicalNoteIcon className="size-4" aria-hidden="true" />
                        </Sign>
                        <RowWords
                            title={<Marked text={song.title} typed={typed} />}
                            detail={
                                <>
                                    <Marked text={song.artist} typed={typed} />
                                    {song.you_on ? (
                                        <span className="font-semibold text-you-ink"> · You're on it at {song.you_on}</span>
                                    ) : song.is_standard ? (
                                        ' · Standard'
                                    ) : null}
                                </>
                            }
                        />
                        <RowSign kind="page" />
                    </Link>
                </li>
            )),
        people: () => shown(results.people).map((person) => <PersonRow key={person.id} person={person} typed={typed} onGo={onGo} />),
        sets: () =>
            shown(results.sets).map((set) => (
                <li key={set.id}>
                    <Link to="/sets/$setId" params={{ setId: set.id }} replace onClick={onGo} className={pageRow}>
                        <Sign>
                            <QueueListIcon className="size-4" aria-hidden="true" />
                        </Sign>
                        <RowWords
                            title={<Marked text={set.name} typed={typed} />}
                            detail={joined([
                                set.is_yours ? 'Your set' : set.run_by ? `${set.run_by}'s set` : null,
                                set.jam
                                    ? `${set.jam.name}, ${set.when === 'tonight' ? 'tonight' : jamDate(set.jam.starts_on)}`
                                    : set.when === 'looking'
                                      ? 'Looking for performers'
                                      : 'Planned',
                                set.when !== 'past' && set.open_parts > 0 ? `${set.open_parts} open ${set.open_parts === 1 ? 'part' : 'parts'}` : null,
                            ])}
                        />
                        <RowSign kind="page" />
                    </Link>
                </li>
            )),
        jams: () =>
            shown(results.jams).map((jam) => (
                <li key={jam.id}>
                    <Link to="/jams/$jamId" params={{ jamId: jam.id }} replace onClick={onGo} className={pageRow}>
                        <Sign>
                            <CalendarDaysIcon className="size-4" aria-hidden="true" />
                        </Sign>
                        <RowWords
                            title={<Marked text={jam.name} typed={typed} />}
                            detail={joined([jam.status === 'in_session' ? 'On now' : jamDate(jam.starts_on), jam.venue])}
                        />
                        <RowSign kind="page" />
                    </Link>
                </li>
            )),
    };

    return (
        <>
            {kinds.map((each) => {
                const count = results[each].length;

                return (
                    <section key={each} aria-label={KIND_NAMES[each]} className="mt-4">
                        <h3 className="mb-1.5 flex items-baseline justify-between text-tag font-extrabold tracking-[0.08em] text-desk-muted uppercase">
                            {KIND_NAMES[each]}
                            {kind === 'all' && count > SHOWN_PER_KIND ? (
                                <button
                                    type="button"
                                    onClick={() => onKind(each)}
                                    className="min-h-8 text-detail font-semibold tracking-normal text-desk-action normal-case focus-visible:outline-2 focus-visible:outline-desk-ink"
                                >
                                    All {count} ›
                                </button>
                            ) : null}
                        </h3>
                        <ul className={cn('paper rounded-[4px]', rowList)}>{groups[each]()}</ul>
                    </section>
                );
            })}
        </>
    );
}

/**
 * Search everything (agreed 2026-12-26, mock-up https://claude.ai/artifact/B7v99jeczkwrtcT3T7dKTH):
 * a full-screen layer over Home, the second exception to "no modals" after the Run sheet. One way
 * out (Close, Escape or back); opening a result goes to its page in the layer's place.
 */
export function SearchEverythingLayer({ onClose }: { onClose: () => void }) {
    const [typed, setTyped] = useState('');
    const [asked, setAsked] = useState('');
    const [kind, setKind] = useState<SearchKind | 'all'>('all');
    const [recent, setRecent] = useState(recentSearches);
    const inputRef = useRef<HTMLInputElement>(null);
    const isAsking = asked.length >= 2;
    const { data: results, isFetching } = useQuery({ ...searchQueryOptions(asked), enabled: isAsking, placeholderData: keepPreviousData });

    useEffect(() => {
        const wait = window.setTimeout(() => setAsked(typed.trim()), 200);

        return () => window.clearTimeout(wait);
    }, [typed]);

    useEffect(() => {
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        inputRef.current?.focus();

        return () => {
            document.body.style.overflow = overflow;
            before?.focus?.();
        };
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const type = (text: string) => {
        setTyped(text);
        setKind('all');
    };

    const go = () => remember(asked);
    const found = isAsking && results ? results : null;
    const isNothing = found !== null && found.order.length === 0 && !isFetching;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Search everything"
            className="fixed inset-0 z-40 flex flex-col bg-desk text-desk-ink motion-safe:animate-[view-up_180ms_ease-out]"
        >
            <div className="mx-auto flex w-full max-w-[45rem] items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1">
                <label className="flex min-h-12 flex-1 items-center gap-2 rounded-[4px] bg-surface px-3 text-ink outline-2 outline-desk-action">
                    <MagnifyingGlassIcon className="size-5 text-muted" aria-hidden="true" />
                    <span className="sr-only">Search everything</span>
                    <input
                        ref={inputRef}
                        type="search"
                        enterKeyHint="search"
                        autoComplete="off"
                        value={typed}
                        onChange={(event) => type(event.target.value)}
                        onKeyDown={(event) => event.key === 'Enter' && remember(typed)}
                        placeholder="Jams, sets, songs, people"
                        className="min-h-11 w-full bg-transparent text-input outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
                    />
                    {typed !== '' ? (
                        <button
                            type="button"
                            onClick={() => {
                                type('');
                                inputRef.current?.focus();
                            }}
                            className="min-h-11 px-1 text-detail text-muted focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            Clear
                        </button>
                    ) : null}
                </label>
                <button
                    type="button"
                    onClick={onClose}
                    className="min-h-11 text-body font-semibold underline decoration-desk-ink/45 underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink"
                >
                    Close
                </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="mx-auto w-full max-w-[45rem] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                    {!isAsking ? (
                        recent.length > 0 ? (
                            <section aria-label="Recent searches" className="mt-4">
                                <h3 className="mb-1.5 flex items-baseline justify-between text-tag font-extrabold tracking-[0.08em] text-desk-muted uppercase">
                                    Recent
                                    <button
                                        type="button"
                                        onClick={() => {
                                            window.localStorage.removeItem(RECENT_KEY);
                                            setRecent([]);
                                        }}
                                        className="min-h-8 text-detail font-semibold tracking-normal text-desk-action normal-case focus-visible:outline-2 focus-visible:outline-desk-ink"
                                    >
                                        Clear
                                    </button>
                                </h3>
                                <ul className={cn('paper rounded-[4px]', rowList)}>
                                    {recent.map((item) => (
                                        <li key={item}>
                                            <button type="button" className={cn(rowTap, 'px-3')} onClick={() => type(item)}>
                                                <Sign>
                                                    <ClockIcon className="size-4" aria-hidden="true" />
                                                </Sign>
                                                <span className="min-w-0 flex-1 text-body">{item}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ) : (
                            <p className="mt-4 text-body text-desk-muted">Find a song, a set, a jam or someone.</p>
                        )
                    ) : null}
                    {found && found.order.length > 0 ? (
                        <>
                            <div className="mt-3">
                                <FilterPills
                                    label="What to show"
                                    value={kind}
                                    onChange={setKind}
                                    pills={[
                                        { value: 'all' as const, label: 'All' },
                                        ...found.order.map((each) => ({ value: each, label: KIND_NAMES[each], count: found[each].length })),
                                    ]}
                                />
                            </div>
                            <Results results={found} typed={asked} kind={kind} onKind={setKind} onGo={go} />
                        </>
                    ) : null}
                    {isNothing ? (
                        <div className="mt-6 flex flex-col gap-2 text-body">
                            <p className="font-semibold">Nothing called “{asked}” yet.</p>
                            <p className="text-desk-muted">It isn’t a song in the songbook, a set, a jam or a member.</p>
                            <p>
                                <Link
                                    to="/songbook"
                                    search={{ q: asked }}
                                    replace
                                    className="font-semibold text-desk-action underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink"
                                >
                                    Find it online and add it to the songbook ›
                                </Link>
                            </p>
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
