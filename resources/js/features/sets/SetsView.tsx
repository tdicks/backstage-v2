import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { SetCard as SharedSetCard } from '@/components/SetCard';
import { dots, StatusDot, type Status } from '@/lib/status';
import { Placeholder } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { NewSetPlus } from '@/components/NewSetPlus';
import { NewSetCard } from '@/features/sheet/NewSetCard';
import { messageOf, sheetKeys } from '@/features/sheet/queries';
import { useHomeWrite } from '@/features/home/queries';
import { ordinal } from '@/features/sheet/tonight';
import { cn } from '@/lib/cn';
import { listInWords } from '@/lib/words';
import { byMonth, dayWordTitle, jamDate } from '@/lib/dates';
import { DeskHeading } from '@/components/DeskHeading';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useRestoreScroll } from '@/lib/useRestoreScroll';
import { plannedSheetId, setsKeys, setsOptions, usePlanSet, type ListedSet, type SetsFilter, type SetsOrder } from './queries';
import { FilteredNote } from '@/components/FilteredNote';
import { CalendarIcon, TicketIcon } from '@heroicons/react/24/outline';
import { RowSign, rowList, rowTap } from '@/components/Row';
import { Fact } from '@/components/Fact';
import { Slot } from '@/components/Slot';
import { InterestToggle, interestWords } from '@/features/sheet/interest';
import { LeavePartLine, TakePartLine } from '@/features/sheet/WhoPlaysLines';
import { asInterestSlot, useInterestHere } from '@/features/parts/OpenSongs';
import { useIsLaptop } from '@/lib/useIsLaptop';
import { FilterPills } from '@/components/FilterPills';
import { SearchBox } from '@/components/SearchBox';
import { SearchResults } from './SearchResults';

const orders: { order: SetsOrder; label: string }[] = [
    { order: 'jam', label: 'By jam' },
    { order: 'newest', label: 'Newest' },
    { order: 'az', label: 'A–Z' },
    { order: 'open', label: 'Open parts' },
];

const openPartsOf = (set: ListedSet) => set.songs.reduce((count, song) => count + song.free_parts.length, 0);

/** A section's sets in the chosen order; By jam keeps the order they came in (agreed 2026-12-26). */
function sorted(sets: ListedSet[], order: SetsOrder): ListedSet[] {
    switch (order) {
        case 'newest':
            return [...sets].sort((a, b) => b.created_at.localeCompare(a.created_at));
        case 'az':
            return [...sets].sort((a, b) => a.name.localeCompare(b.name));
        case 'open':
            return [...sets].sort((a, b) => openPartsOf(b) - openPartsOf(a));
        default:
            return sets;
    }
}

const filters: { filter: SetsFilter; label: string }[] = [
    { filter: 'yours', label: 'Yours' },
    { filter: 'planned', label: 'Planned' },
    { filter: 'everyone', label: "Everyone's" },
    { filter: 'past', label: 'Past' },
];

/** For a short row: "tonight · 3rd up", "on now", "played", "planned", or the jam's date. */
function whenSay(set: ListedSet): string {
    if (set.jam === null) {
        return 'planned';
    }

    if (set.when !== 'tonight') {
        return jamDate(set.jam.starts_on);
    }

    const day = set.jam.day_word;

    switch (set.place?.state) {
        case 'on_now':
            return 'on now';
        case 'played':
            return `${day} · played`;
        case 'skipped':
            return `skipped ${day}`;
        default:
            return set.place?.place ? `${day} · ${ordinal(set.place.place)} up` : day;
    }
}

/** Every set opens its own page, scheduled or planned (agreed 2026-12-23); its jam's name there goes to the jam. */
function SetLink({ set, className, label, children }: { set: ListedSet; className: string; label?: string; children: ReactNode }) {
    return (
        <Link to="/sets/$setId" params={{ setId: set.id }} state={cameFrom('Sets')} aria-label={label} className={className}>
            {children}
        </Link>
    );
}

/**
 * Sets (agreed 2026-12-21, mock-up https://claude.ai/artifact/XSSBrLWu9SbbN2Cc115CuP), once My sets.
 * Yours: sets you run, collaborate on or play in, tonight first, then coming up, then your planned sets
 * (no jam yet). Planned: just those. Everyone's: every set tonight and coming up. Past: everything
 * at earlier jams. Search finds sets by name, song or who runs them. Each opens on its jam's sheet,
 * or on its own page while it's planned.
 */
export function SetsView({
    filter,
    onFilterChange,
    order = 'jam',
    onOrderChange,
    search: searchInAddress,
    onSearchChange,
}: {
    filter: SetsFilter;
    onFilterChange: (filter: SetsFilter) => void;
    order?: SetsOrder;
    onOrderChange?: (order: SetsOrder) => void;
    search?: string;
    onSearchChange?: (search: string) => void;
}) {
    const [typed, setTyped] = useState(searchInAddress ?? '');
    // The lookup waits for typing to pause; on its route the address follows every key, so coming
    // back to Sets finds the search as it was.
    const search = useDebouncedValue(typed.trim());
    const type = (next: string) => {
        setTyped(next);
        onSearchChange?.(next.trim());
    };

    const { data: fetched, isPending, error } = useQuery(setsOptions(filter, search));
    // Once you press a note on a card, the list holds still (no card moves or goes) until the
    // filter or search changes or Sets is opened again, as on Parts you could play (agreed 2026-12-30).
    const listKey = `${filter}|${search}`;
    const [heldList, setHeldList] = useState<{ key: string; data: typeof fetched } | null>(null);
    const data = heldList !== null && heldList.key === listKey ? heldList.data : fetched;
    const holdList = () => setHeldList((was) => (was?.key === listKey ? was : { key: listKey, data: fetched }));
    useRestoreScroll(data !== undefined);
    const isSearching = search !== '';
    const { data: pastFound } = useQuery({ ...setsOptions('past', search), enabled: isSearching && filter !== 'past' });
    const { tell } = useUndo();
    const planSet = usePlanSet(tell);
    const navigate = useNavigate();

    // A blank set waiting for Plan set; nothing is saved until then (agreed 2026-12-21).
    const [isPlanning, setIsPlanning] = useState(false);
    const [isChoosingOrder, setIsChoosingOrder] = useState(false);
    const orderLabel = orders.find((each) => each.order === order)?.label ?? 'By jam';
    const { data: me } = useQuery(meQueryOptions());

    const plan = (name: string | null) =>
        void planSet
            .mutateAsync(name)
            .then((set) => navigate({ to: '/sets/$setId', params: { setId: set.id }, state: cameFrom('Sets') }))
            .catch(() => null);

    const planning = isPlanning ? (
        <NewSetCard
            suggestedName={me ? `${me.name}'s set` : 'Your set'}
            actionLabel="Plan set"
            note="Only the people on this set see this until scheduled"
            isSaving={planSet.isPending}
            onSave={plan}
            onCancel={() => setIsPlanning(false)}
        />
    ) : null;

    let body: ReactNode;

    if (isPending) {
        body = <Placeholder label="Opening sets" rows={3} shape="card" />;
    } else if (data === undefined) {
        body = <p className="text-body text-desk-muted">{messageOf(error, "Couldn't open sets.")}</p>;
    } else if (isSearching) {
        body = <SearchResults current={data.sets} past={filter === 'past' ? [] : (pastFound?.sets ?? [])} search={search} />;
    } else if (filter === 'past') {
        body =
            data.sets.length === 0 ? (
                <p className="text-body text-desk-muted">No past sets yet.</p>
            ) : (
                <>
                    <FoundList sets={data.sets} search="" label="Past sets" />
                    {data.pastCount > data.sets.length ? (
                        <p className="text-body text-desk-muted">
                            The latest {data.sets.length} of {data.pastCount}.
                        </p>
                    ) : null}
                </>
            );
    } else {
        const tonight = data.sets.filter((set) => set.when === 'tonight');
        const comingUp = data.sets.filter((set) => set.when === 'coming_up');
        // Your own planned sets that are looking go with everyone else's (agreed 2026-12-26).
        const planned = data.sets.filter((set) => set.when === 'planned' && !set.is_looking_for_performers);
        const looking = data.sets.filter((set) => set.when === 'looking' || (set.when === 'planned' && set.is_looking_for_performers));
        const scheduledCount = tonight.length + comingUp.length;
        const isByJam = order === 'jam';
        const sectionCount = [scheduledCount, looking.length, planned.length].filter((count) => count > 0).length;
        // Yours first, then the rest, keeping each group's order.
        const yoursFirst = (sets: ListedSet[]) => [
            ...sets.filter((set) => set.role === 'runs' || set.role === 'helps'),
            ...sets.filter((set) => set.role === 'plays' || set.role === 'none'),
        ];

        body = (
            <>
                {data.sets.length === 0 ? (
                    <div className="paper rounded-[4px] px-4 py-3">
                        <p className="font-semibold">{filter === 'planned' ? 'No planned sets' : 'No sets yet'}</p>
                        <p className="mt-1 text-body text-muted">
                            {filter === 'planned'
                                ? 'Plan a set ahead of any jam. Only the people on a planned set can see the set.'
                                : 'Sets you run, collaborate on or play in.'}
                        </p>
                    </div>
                ) : null}
                {scheduledCount > 0 ? (
                    <Section
                        name="scheduled"
                        title="Scheduled"
                        count={scheduledCount}
                        canFold={sectionCount > 1}
                        isTonight={tonight.length > 0}
                        peek={scheduledPeek(tonight, comingUp)}
                    >
                        {isByJam ? (
                            <>
                                {tonight.length > 0 ? (
                                    <Group
                                        title={`${dayWordTitle(tonight[0]?.jam?.day_word ?? 'tonight')} · ${tonight[0]?.jam?.name ?? ''}`}
                                        sets={yoursFirst(tonight)}
                                    />
                                ) : null}
                                {comingUp.length > 0 ? <ComingUp sets={comingUp} /> : null}
                            </>
                        ) : (
                            // No month headings, so each card says its jam and date.
                            <SetList label="Scheduled sets" sets={sorted([...tonight, ...comingUp], order)} />
                        )}
                    </Section>
                ) : null}
                {looking.length > 0 ? (
                    <Section
                        name="looking"
                        title="Looking for performers"
                        note="Not scheduled yet. Anyone can sign up."
                        count={looking.length}
                        canFold={sectionCount > 1}
                        peek={listInWords(looking.map((set) => set.name))}
                    >
                        <SetList label="Looking for performers" sets={sorted(looking, order)} />
                    </Section>
                ) : null}
                {planned.length > 0 ? (
                    <Section
                        name="planned"
                        title="Planned"
                        note="Not scheduled yet. Only the people on a set can see the set."
                        count={planned.length}
                        canFold={sectionCount > 1}
                        peek={listInWords(planned.map((set) => set.name))}
                    >
                        <SetList label="Planned" sets={sorted(planned, order)} />
                    </Section>
                ) : null}
                {filter !== 'everyone'
                    ? (planning ?? (
                          <button
                              type="button"
                              onClick={() => setIsPlanning(true)}
                              className="mt-1 min-h-14 rounded-[4px] border-[1.5px] border-dashed border-desk-action/70 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                          >
                              + Plan a set
                          </button>
                      ))
                    : null}
                {filter === 'yours' && data.othersCount > 0 ? (
                    <FilteredNote
                        words={`Showing your sets. ${data.othersCount} more by others.`}
                        action="See everyone's"
                        onAction={() => onFilterChange('everyone')}
                    />
                ) : null}
                {filter === 'planned' ? (
                    <FilteredNote words="Showing your planned sets." action="See all your sets" onAction={() => onFilterChange('yours')} />
                ) : null}
            </>
        );
    }

    // On a laptop two columns (agreed 2026-12-30, board M of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
    // finding, filters and order on the left, the sets on the right.
    return (
        <HoldList.Provider value={holdList}>
            <section className="flex flex-col gap-3 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-x-8">
                <div className="flex flex-col gap-3">
                    <div className="flex items-center">
                        <h1 className="text-title text-desk-ink">Sets</h1>
                        <NewSetPlus
                            label="Plan a set"
                            onClick={() => {
                                type('');
                                if (filter === 'everyone' || filter === 'past') {
                                    onFilterChange('yours');
                                }
                                setIsPlanning(true);
                            }}
                        />
                    </div>
                    <SearchBox label="Find a set" value={typed} onChange={type} placeholder="Find a set or a song" />
                    <FilterPills
                        label="Show"
                        pills={filters.map((each) => ({
                            value: each.filter,
                            label: each.label,
                            count: each.filter === 'planned' && (data?.plannedCount ?? 0) > 0 ? data?.plannedCount : undefined,
                        }))}
                        value={filter}
                        onChange={onFilterChange}
                        isListOnWide
                    />
                    {!isSearching && filter !== 'past' && data !== undefined && data.sets.length > 0 ? (
                        <>
                            <div className="-mt-1 flex min-h-11 items-center justify-between gap-3 text-detail text-desk-ink">
                                <span className="text-desk-muted">{data.sets.length === 1 ? '1 set' : `${data.sets.length} sets`}</span>
                                <button
                                    type="button"
                                    aria-expanded={isChoosingOrder}
                                    aria-label={`Order: ${orderLabel}`}
                                    onClick={() => setIsChoosingOrder((open) => !open)}
                                    className={cn(
                                        'inline-flex min-h-11 items-center gap-1 font-semibold underline decoration-desk-ink/45 underline-offset-3 focus-visible:outline-2 focus-visible:outline-desk-ink',
                                        isChoosingOrder && 'no-underline',
                                    )}
                                >
                                    {orderLabel}
                                    <ChevronDownIcon className={cn('size-4 transition-transform', isChoosingOrder && 'rotate-180')} aria-hidden="true" />
                                </button>
                            </div>
                            {isChoosingOrder ? (
                                <div role="group" aria-label="Order" className="paper line-open -mt-1 flex flex-wrap gap-x-4 rounded-[4px] px-4 text-body">
                                    {orders.map((each) => (
                                        <button
                                            key={each.order}
                                            type="button"
                                            aria-pressed={order === each.order}
                                            onClick={() => {
                                                setIsChoosingOrder(false);
                                                onOrderChange?.(each.order);
                                            }}
                                            className={cn(
                                                'min-h-11 font-semibold focus-visible:outline-2 focus-visible:outline-ink',
                                                order === each.order ? 'text-ink shadow-[inset_0_-2px_0_var(--color-ink)]' : 'text-muted',
                                            )}
                                        >
                                            {each.label}
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                        </>
                    ) : null}
                </div>
                <div className="flex flex-col gap-3 lg:pt-1">{body}</div>
            </section>
        </HoldList.Provider>
    );
}

/**
 * Sets coming up by month, then by jam: "Fri 8 Jan · Friday jam" and its sets, whose cards then leave
 * the jam out (agreed 2026-12-24, option B of https://claude.ai/artifact/Ti1NWXMZzCX4wht5XZYAJi).
 */
function ComingUp({ sets }: { sets: ListedSet[] }) {
    const dated = sets.flatMap((set) => (set.jam ? [{ set, jam: set.jam }] : [])).sort((a, b) => a.jam.starts_on.localeCompare(b.jam.starts_on));

    return (
        <section aria-label="Coming up" className="flex flex-col">
            {byMonth(dated, ({ jam }) => jam.starts_on).map(({ month, heading, items }) => {
                const jams = items.reduce<{ jam: NonNullable<ListedSet['jam']>; sets: ListedSet[] }[]>((groups, { set, jam }) => {
                    const last = groups.at(-1);

                    if (last?.jam.id === jam.id) {
                        last.sets.push(set);
                    } else {
                        groups.push({ jam, sets: [set] });
                    }

                    return groups;
                }, []);

                return (
                    <section key={month} aria-labelledby={`sets-${month}`} className="mt-1 [&+&]:mt-5">
                        <DeskHeading id={`sets-${month}`} level={3}>
                            {heading}
                        </DeskHeading>
                        {jams.map(({ jam, sets: onJam }, index) => {
                            const label = `${jamDate(jam.starts_on, undefined, false)} · ${jam.name}`;

                            // 16px above each jam after the first, so its line belongs to the cards under it.
                            return (
                                <div key={jam.id} className={index > 0 ? 'mt-4' : undefined}>
                                    <h3 className="mb-2 flex items-center gap-1.5 text-detail font-semibold text-desk-muted">
                                        <TicketIcon className="size-4 flex-none" aria-hidden="true" />
                                        {label}
                                    </h3>
                                    <ul aria-label={label} className={setGrid}>
                                        {onJam.map((set) => (
                                            <li key={set.id}>
                                                <SetCard set={set} isUnderJam />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            );
                        })}
                    </section>
                );
            })}
        </section>
    );
}

/** Sets one under another, on a laptop too, where each shows its first songs (agreed 2026-12-30, board S2). */
const setGrid = 'flex flex-col gap-4';

function Group({ title, sets }: { title: string; sets: ListedSet[] }) {
    return (
        <>
            <h3 className="mt-1 text-body font-bold text-desk-muted">{title}</h3>
            <SetList label={title} sets={sets} isUnderJam />
        </>
    );
}

function SetList({ label, sets, isUnderJam = false }: { label: string; sets: ListedSet[]; isUnderJam?: boolean }) {
    return (
        <ul aria-label={label} className={setGrid}>
            {sets.map((set) => (
                <li key={set.id}>
                    <SetCard set={set} isUnderJam={isUnderJam} />
                </li>
            ))}
        </ul>
    );
}

type SectionName = 'scheduled' | 'looking' | 'planned';

const FOLDED_KEY = 'backstage.sets.folded';

/** What's folded on this phone, and the day it was folded: `{ planned: '2026-12-26' }`. */
function readFolded(): Partial<Record<SectionName, string>> {
    try {
        return JSON.parse(window.localStorage.getItem(FOLDED_KEY) ?? '{}') as Partial<Record<SectionName, string>>;
    } catch {
        return {};
    }
}

function todayIso(): string {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * A section of Sets: Scheduled, Looking for performers or Planned (agreed 2026-12-26, mock-up
 * https://claude.ai/artifact/MUGQ9EnEvukSdDjqkqhrky). Its heading folds it in place; folded, it
 * keeps its count and a line naming what's in it. This phone remembers what's folded, but on a
 * jam night Scheduled opens again unless it was folded that day, so tonight's sets aren't hidden.
 */
function Section({
    name,
    title,
    note,
    count,
    peek,
    canFold,
    isTonight = false,
    children,
}: {
    name: SectionName;
    title: string;
    note?: string;
    count: number;
    peek: string;
    canFold: boolean;
    isTonight?: boolean;
    children: ReactNode;
}) {
    const [folded, setFolded] = useState(readFolded);
    const foldedOn = folded[name];
    const isFolded = canFold && foldedOn !== undefined && (!isTonight || foldedOn === todayIso());
    const counted = `${count} ${count === 1 ? 'set' : 'sets'}`;

    const toggle = () => {
        const next = { ...readFolded() };

        if (isFolded) {
            delete next[name];
        } else {
            next[name] = todayIso();
        }

        window.localStorage.setItem(FOLDED_KEY, JSON.stringify(next));
        setFolded(next);
    };

    const words = (
        <>
            <span className="min-w-0 flex-1">{title}</span>
            <span className="flex flex-none items-center gap-1 font-sans text-detail font-medium text-desk-muted">
                {counted}
                {canFold ? (
                    <ChevronDownIcon
                        className={cn('size-5 transition-transform motion-reduce:transition-none', !isFolded && 'rotate-180')}
                        aria-hidden="true"
                    />
                ) : null}
            </span>
        </>
    );

    return (
        <section aria-label={title} className="flex flex-col gap-3 border-t border-desk-ink/20 pt-4 first-of-type:border-t-0 first-of-type:pt-1">
            <div>
                <h2 className="text-section text-desk-ink">
                    {canFold ? (
                        <button
                            type="button"
                            aria-expanded={!isFolded}
                            onClick={toggle}
                            className="flex min-h-11 w-full items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                        >
                            {words}
                        </button>
                    ) : (
                        <span className="flex min-h-11 items-center gap-3">{words}</span>
                    )}
                </h2>
                {isFolded ? (
                    <p className="truncate text-detail text-desk-muted">{peek}</p>
                ) : note ? (
                    <p className="text-detail text-desk-muted">{note}</p>
                ) : null}
            </div>
            {isFolded ? null : children}
        </section>
    );
}

/** Folded Scheduled's line: "Tonight: Funk hour · Fri 15 Jan: Soul corner". */
function scheduledPeek(tonight: ListedSet[], comingUp: ListedSet[]): string {
    const byJam = new Map<number, { label: string; names: string[] }>();

    for (const set of [...comingUp].sort((a, b) => (a.jam?.starts_on ?? '').localeCompare(b.jam?.starts_on ?? ''))) {
        if (set.jam) {
            const entry = byJam.get(set.jam.id) ?? { label: jamDate(set.jam.starts_on, undefined, false), names: [] };
            entry.names.push(set.name);
            byJam.set(set.jam.id, entry);
        }
    }

    return [
        ...(tonight.length > 0 ? [`${dayWordTitle(tonight[0]?.jam?.day_word ?? 'tonight')}: ${tonight.map((set) => set.name).join(', ')}`] : []),
        ...[...byJam.values()].map(({ label, names }) => `${label}: ${names.join(', ')}`),
    ].join(' · ');
}

/** One line per set, for the Past list. */
function FoundList({ sets, search, label }: { sets: ListedSet[]; search: string; label: string }) {
    const lower = search.toLowerCase();

    return (
        <ul aria-label={label} className={cn('paper rounded-[4px] px-4 shadow-(--note-shadow)', rowList)}>
            {sets.map((set) => {
                const song = lower === '' ? undefined : set.songs.find((candidate) => candidate.title.toLowerCase().includes(lower));
                const said = [set.run_by, song?.title].filter((part): part is string => Boolean(part));

                return (
                    <li key={set.id}>
                        <SetLink set={set} className={cn(rowTap, 'text-body')}>
                            <span className="min-w-0 flex-1">
                                <span className="font-semibold">{set.name}</span>
                                {said.length > 0 ? <span className="text-muted"> · {said.join(' · ')}</span> : null}
                            </span>
                            <span className="flex-none text-detail text-muted">
                                {set.when === 'past' && set.jam
                                    ? `${jamDate(set.jam.starts_on)} · ${set.played_count} of ${set.song_count} played`
                                    : whenSay(set)}
                            </span>
                            <RowSign kind="page" />
                        </SetLink>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * One set's card (agreed 2026-12-21, mock-up https://claude.ai/artifact/4Wmxc9sFNq58Biu6ZAC2Pn).
 * Tapping a song opens its notes underneath, doing what they do on the sheet; tapping anywhere
 * else opens the set: its own page while planned, or its jam's sheet.
 */
/**
 * A set on Sets: the jam page's folded card, with › because the whole card opens the set's page
 * (agreed 2026-12-24, mock-up https://claude.ai/artifact/M2UvNXQNBspxXMBLbvefUr). Its songs are on
 * that page, one tap away; this is for finding the set.
 */
function SetCard({ set, isUnderJam = false }: { set: ListedSet; /** Under its jam's heading, which says the jam and the date. */ isUnderJam?: boolean }) {
    // Notes pressed on this card count in its facts straight away, not once the page is reopened.
    const notes = usePressNote(set);
    const gainedOn = (song: ListedSong) => gained(song, notes.pressed);
    const yourSongCount = set.songs.filter((song) => song.your_parts.length + gainedOn(song) > 0).length;
    const freeParts = {
        free: set.songs.reduce((count, song) => count + song.free_parts.length - gainedOn(song), 0),
        total: set.songs.reduce((count, song) => count + song.part_count, 0),
    };

    return (
        <SharedSetCard
            title={set.name}
            heading={
                <h3 className="text-heading">
                    <SetLink
                        set={set}
                        label={set.jam === null ? `${set.name}, planned` : `${set.name}, ${set.jam.name}`}
                        className="flex w-full items-start gap-3 text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <span className="min-w-0 flex-1">{set.name}</span>
                        <ChevronRightIcon className="mt-1 size-5 flex-none text-muted" aria-hidden="true" />
                    </SetLink>
                </h3>
            }
            organiser={set.run_by ?? undefined}
            isYours={set.role === 'runs'}
            collaborators={[
                ...(set.role === 'helps' ? [{ id: 'you', name: 'you', isYou: true }] : []),
                ...set.helpers.map((helper) => ({ id: helper, name: helper })),
            ]}
            isFeatured={set.is_featured}
            isTakingNames={set.jam === null || set.is_taking_names}
            freeParts={set.jam === null && !set.is_looking_for_performers ? undefined : freeParts}
            badge={set.when === 'tonight' ? <TonightBadge set={set} /> : undefined}
            description={set.description ? <p className="mt-2 text-body whitespace-pre-line">{set.description}</p> : undefined}
            where={
                // A planned set's section says it isn't scheduled yet (agreed 2026-12-26).
                set.jam === null ? undefined : isUnderJam ? undefined : (
                    <>
                        <Fact Icon={TicketIcon}>{set.jam.name}</Fact>
                        <Fact Icon={CalendarIcon}>{set.when === 'tonight' ? dayWordTitle(set.jam.day_word) : jamDate(set.jam.starts_on)}</Fact>
                    </>
                )
            }
            isOpen={false}
            songCount={set.song_count}
            yourSongCount={yourSongCount}
            preview={<FirstSongs set={set} notes={notes} />}
        >
            {null}
        </SharedSetCard>
    );
}

const SONGS_SHOWN = 3;

/** Holds the Sets list still once a note on a card is pressed. */
const HoldList = createContext<() => void>(() => undefined);

/**
 * On a laptop, under a set's facts (agreed 2026-12-30, board S2 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
 * its first three songs, each with the parts you're on and the free ones, and how many are taken,
 * then "9 more ›". Who's on the other parts is on the set's page; the whole card opens it.
 */
function FirstSongs({ set, notes }: { set: ListedSet; notes: ReturnType<typeof usePressNote> }) {
    const isLaptop = useIsLaptop();
    const { pressed, press, isBusy, interestedHere, setInterest, openSlotId, setOpenSlotId } = notes;
    const jamId = set.jam?.id ?? null;

    if (!isLaptop || set.songs.length === 0) {
        return null;
    }

    const more = set.song_count - Math.min(set.songs.length, SONGS_SHOWN);

    return (
        <div>
            <ul aria-label={`Songs on ${set.name}`}>
                {set.songs.slice(0, SONGS_SHOWN).map((song) => {
                    const isYours = (note: ListedNote) => pressed[note.slot_id]?.isYours ?? note.is_yours;

                    return (
                        <li key={song.id} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-4 border-t border-rule py-2.5">
                            <span className="min-w-0">
                                <span className="block truncate text-body font-semibold">{song.title}</span>
                                <span className="block truncate text-detail text-muted">{song.artist}</span>
                                <span className="block text-detail text-muted">
                                    {song.part_count - song.free_parts.length + gained(song, pressed)} of {song.part_count} taken
                                </span>
                            </span>
                            <span className="flex flex-wrap gap-2">
                                {song.notes.map((note) => {
                                    const part = note.part.toLowerCase();
                                    const isMine = isYours(note);
                                    const { interest, isYourInterest } = isMine
                                        ? { interest: undefined, isYourInterest: false }
                                        : interestWords(asInterestSlot(note, interestedHere));

                                    return (
                                        <Slot
                                            key={note.slot_id}
                                            part={note.part}
                                            shortPart={note.short_part}
                                            state={isMine ? 'you' : 'free'}
                                            interest={interest}
                                            isYourInterest={isYourInterest}
                                            isOpen={openSlotId === note.slot_id}
                                            actionLabel={isMine ? `Take your name off ${part} on ${song.title}` : `Sign up for ${part} on ${song.title}`}
                                            onPress={
                                                note.can_press && !isBusy ? () => setOpenSlotId(openSlotId === note.slot_id ? null : note.slot_id) : undefined
                                            }
                                            className="w-28"
                                        />
                                    );
                                })}
                            </span>
                            {song.notes.map((note) => {
                                if (openSlotId !== note.slot_id) {
                                    return null;
                                }

                                const close = () => setOpenSlotId(null);

                                if (isYours(note)) {
                                    return (
                                        <LeavePartLine
                                            key={note.slot_id}
                                            part={note.part}
                                            songTitle={song.title}
                                            onLeave={() => press(song, note, true)}
                                            onClose={close}
                                            className="col-span-2"
                                        />
                                    );
                                }

                                const interestSlot = asInterestSlot(note, interestedHere);

                                return (
                                    <TakePartLine
                                        key={note.slot_id}
                                        part={note.part}
                                        songTitle={song.title}
                                        onTake={() => press(song, note, false)}
                                        onClose={close}
                                        className="col-span-2"
                                        interest={{
                                            slot: interestSlot,
                                            isOnJam: jamId !== null,
                                            button: (
                                                <InterestToggle
                                                    slot={interestSlot}
                                                    songTitle={song.title}
                                                    onShow={() => {
                                                        setInterest(jamId, song.title, note, true);
                                                        close();
                                                    }}
                                                    onDrop={() => {
                                                        setInterest(jamId, song.title, note, false);
                                                        close();
                                                    }}
                                                />
                                            ),
                                        }}
                                    />
                                );
                            })}
                        </li>
                    );
                })}
            </ul>
            {more > 0 ? (
                <Link
                    to="/sets/$setId"
                    params={{ setId: set.id }}
                    state={cameFrom('Sets')}
                    className="relative flex min-h-11 items-center gap-1 border-t border-rule text-body font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    {more} more
                    <ChevronRightIcon className="size-4" aria-hidden="true" />
                </Link>
            ) : null}
        </div>
    );
}

type ListedSong = ListedSet['songs'][number];
type ListedNote = ListedSong['notes'][number];
type PressedNotes = ReturnType<typeof usePressNote>['pressed'];

/** How many more of a song's parts are yours since its notes were pressed here: +1 signed up, -1 taken off. */
function gained(song: ListedSong, pressed: PressedNotes): number {
    return song.notes.reduce((sum, note) => {
        const isYours = pressed[note.slot_id]?.isYours ?? note.is_yours;

        return sum + (isYours === note.is_yours ? 0 : isYours ? 1 : -1);
    }, 0);
}

/**
 * A Sets card's notes do what they do on the set's page (agreed 2026-12-30): two taps (user decision
 * 2027-01-01). A free note opens the sheet's tray, I'm interested · Take it; yours opens Cancel ·
 * Take my name off. Each change has Undo and the note changes where it is. One tray is open at a
 * time on a card. `pressed` holds the notes changed here, with their version now.
 */
function usePressNote(set: ListedSet) {
    const [pressed, setPressed] = useState<Record<number, { isYours: boolean; version: number }>>({});
    const [openSlotId, setOpenSlotId] = useState<number | null>(null);
    const { interestedHere, setInterest } = useInterestHere();
    const latest = useRef(pressed);
    latest.current = pressed;
    const write = useHomeWrite();
    const queryClient = useQueryClient();
    const { tell, offerUndo } = useUndo();
    const jamId = set.jam?.id ?? null;
    const holdList = useContext(HoldList);
    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: setsKeys.all(), refetchType: 'none' });
        void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId ?? plannedSheetId(set.id)) });
    };

    const change = (note: ListedNote, isYours: boolean, version: number, then?: () => void) =>
        write.mutate(
            { kind: isYours ? 'take-off' : 'sign-up', slotId: note.slot_id, version, jamId },
            {
                onSuccess: (slot) => {
                    setPressed((was) => ({ ...was, [note.slot_id]: { isYours: !isYours, version: slot.version } }));
                    then?.();
                },
                onError: (error) => tell(messageOf(error, isYours ? "Couldn't take your name off. Try again." : "Couldn't put your name down. Try again.")),
                onSettled: refresh,
            },
        );

    const press = (song: ListedSong, note: ListedNote, isYours: boolean) => {
        const part = note.part.toLowerCase();
        holdList();
        setOpenSlotId(null);

        change(note, isYours, pressed[note.slot_id]?.version ?? note.version, () =>
            offerUndo({
                message: isYours ? `Removed you from ${part} on ${song.title}` : `You're on ${part} for ${song.title}`,
                onUndo: () => {
                    const now = latest.current[note.slot_id];

                    if (now !== undefined) {
                        change(note, now.isYours, now.version);
                    }
                },
            }),
        );
    };

    return { pressed, press, isBusy: write.isPending, interestedHere, setInterest, openSlotId, setOpenSlotId };
}

/** Where a set stands tonight, in its songs line: "On now", "2nd up", "Played" or "Skipped", as on the jam. */
function TonightBadge({ set }: { set: ListedSet }) {
    const status: Status | null =
        set.place?.state === 'on_now'
            ? { label: 'On now', dot: dots.live, isLive: true }
            : set.place?.state === 'played'
              ? { label: 'Played', dot: dots.quiet }
              : set.place?.state === 'skipped'
                ? { label: 'Skipped', dot: dots.quiet }
                : set.place?.place
                  ? { label: `${ordinal(set.place.place)} up`, dot: dots.open }
                  : null;

    return status ? <StatusDot status={status} className="text-muted" /> : null;
}
