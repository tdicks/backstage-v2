import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { useKeepTappedInPlace } from '@/lib/useKeepTappedInPlace';
import { Placeholder } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { WhoRuns } from '@/components/WhoRuns';
import { meQueryOptions } from '@/features/auth/queries';
import { NewSetPlus } from '@/components/NewSetPlus';
import { NewSetCard } from '@/features/sheet/NewSetCard';
import { SongOnSheet, type OpenLine } from '@/features/sheet/JamSheetView';
import { jamQueryOptions, messageOf, useSignUp, useTakeNameOff, useUndoUnlessChanged } from '@/features/sheet/queries';
import { ordinal } from '@/features/sheet/tonight';
import { cn } from '@/lib/cn';
import { byMonth, jamDate } from '@/lib/dates';
import { DeskHeading } from '@/components/DeskHeading';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useRestoreScroll } from '@/lib/useRestoreScroll';
import { listInWords } from '@/lib/words';
import { plannedSetOptions, plannedSheetId, setsOptions, usePlanSet, type ListedSet, type SetsFilter } from './queries';
import { CalendarIcon, TicketIcon } from '@heroicons/react/24/outline';
import { RowSign, rowList, rowTap } from '@/components/Row';
import { Fact } from '@/components/Fact';
import { FilterPills } from '@/components/FilterPills';
import { SearchBox } from '@/components/SearchBox';

const chip = 'rounded-full px-2 py-px text-tag whitespace-nowrap';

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

    switch (set.place?.state) {
        case 'on_now':
            return 'on now';
        case 'played':
            return 'tonight · played';
        case 'skipped':
            return 'skipped tonight';
        default:
            return set.place?.place ? `tonight · ${ordinal(set.place.place)} up` : 'tonight';
    }
}

/** The calendar line on a scheduled set: "Tonight · 3rd up", "On now" in green, "Tonight · played", or the jam's date. */
function WhenLine({ set, jam }: { set: ListedSet; jam: NonNullable<ListedSet['jam']> }) {
    if (set.when !== 'tonight') {
        return <>{jamDate(jam.starts_on)}</>;
    }

    switch (set.place?.state) {
        case 'on_now':
            return <span className="font-semibold text-emerald-700">On now</span>;
        case 'played':
            return <>Tonight · played</>;
        case 'skipped':
            return <>Skipped tonight</>;
        default:
            return <>{set.place?.place ? `Tonight · ${ordinal(set.place.place)} up` : 'Tonight'}</>;
    }
}

/** What a set still needs on a song: "drums free", "3 parts free" or "full". */
function freeSay(parts: string[], hasParts: boolean): string {
    if (!hasParts) {
        return 'no parts yet';
    }

    if (parts.length === 0) {
        return 'full';
    }

    return parts.length <= 2 ? `${listInWords(parts.map((part) => part.toLowerCase()))} free` : `${parts.length} parts free`;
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
 * Yours: sets you run, help with or play in, tonight first, then coming up, then your planned sets
 * (no jam yet). Planned: just those. Everyone's: every set tonight and coming up. Past: everything
 * at earlier jams. Search finds sets by name, song or who runs them. Each opens on its jam's sheet,
 * or on its own page while it's planned.
 */
export function SetsView({
    filter,
    onFilterChange,
    search: searchInAddress,
    onSearchChange,
}: {
    filter: SetsFilter;
    onFilterChange: (filter: SetsFilter) => void;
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

    const { data, isPending, error } = useQuery(setsOptions(filter, search));
    useRestoreScroll(data !== undefined);
    const isSearching = search !== '';
    const { data: pastFound } = useQuery({ ...setsOptions('past', search), enabled: isSearching && filter !== 'past' });
    const { tell } = useUndo();
    const planSet = usePlanSet(tell);
    const navigate = useNavigate();

    // A blank set waiting for Plan set; nothing is saved until then (agreed 2026-12-21).
    const [isPlanning, setIsPlanning] = useState(false);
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
        const past = filter === 'past' ? [] : (pastFound?.sets ?? []);

        body = (
            <>
                <h2 className="mt-1 text-body font-bold text-desk-muted">
                    {data.sets.length === 0 ? `No sets with “${search}”` : `${data.sets.length} ${data.sets.length === 1 ? 'set' : 'sets'} with “${search}”`}
                </h2>
                {data.sets.length > 0 ? <FoundList sets={data.sets} search={search} label="Sets found" /> : null}
                {past.length > 0 ? (
                    <>
                        <h2 className="mt-3 text-body font-bold text-desk-muted">Past · {past.length}</h2>
                        <FoundList sets={past} search={search} label="Past sets found" />
                    </>
                ) : null}
            </>
        );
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
        const planned = data.sets.filter((set) => set.when === 'planned');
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
                                ? "Plan a set before there's a jam for it. Only you and the people on it see it until it's on one."
                                : "Sets you run, help with or play in show here. Start one on a jam's sheet, or plan one for later."}
                        </p>
                    </div>
                ) : null}
                {tonight.length > 0 ? <Group title={`Tonight · ${tonight[0]?.jam?.name ?? ''}`} sets={yoursFirst(tonight)} /> : null}
                {comingUp.length > 0 ? <ComingUp sets={comingUp} /> : null}
                {planned.length > 0 ? <Group title={filter === 'planned' ? 'Not on a jam yet' : 'Planned · not on a jam yet'} sets={planned} /> : null}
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
            </>
        );
    }

    return (
        <section className="flex flex-col gap-3">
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
                label="Sets"
                pills={filters.map((each) => ({
                    value: each.filter,
                    label: each.label,
                    count: each.filter === 'planned' && (data?.plannedCount ?? 0) > 0 ? data?.plannedCount : undefined,
                }))}
                value={filter}
                onChange={onFilterChange}
            />
            {body}
        </section>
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
                    <section key={month} aria-labelledby={`sets-${month}`}>
                        <DeskHeading id={`sets-${month}`}>{heading}</DeskHeading>
                        {jams.map(({ jam, sets: onJam }) => {
                            const label = `${jamDate(jam.starts_on, undefined, false)} · ${jam.name}`;

                            return (
                                <div key={jam.id}>
                                    <h3 className="mb-2 flex items-center gap-1.5 text-detail font-semibold text-desk-muted">
                                        <TicketIcon className="size-4 flex-none" aria-hidden="true" />
                                        {label}
                                    </h3>
                                    <ul aria-label={label} className="flex flex-col gap-4">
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

function Group({ title, sets }: { title: string; sets: ListedSet[] }) {
    return (
        <>
            <h2 className="mt-3 text-body font-bold text-desk-muted">{title}</h2>
            <ul aria-label={title} className="flex flex-col gap-4">
                {sets.map((set) => (
                    <li key={set.id}>
                        <SetCard set={set} />
                    </li>
                ))}
            </ul>
        </>
    );
}

/** One line per set: for search results and past sets. */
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
function SetCard({ set, isUnderJam = false }: { set: ListedSet; /** Under its jam's heading, which says the jam and the date. */ isUnderJam?: boolean }) {
    const yourSongs = set.songs.filter((song) => song.your_parts.length > 0);
    const songs = set.role === 'plays' ? yourSongs : set.songs;
    const isPlanned = set.jam === null;
    const navigate = useNavigate();
    const [openSongs, setOpenSongs] = useState<number[]>([]);

    const openSet = () => void navigate({ to: '/sets/$setId', params: { setId: set.id }, state: cameFrom('Sets') });

    return (
        // The set's name is the link for keyboards and screen readers; the rest of the card is a bigger tap target.
        <div
            onClick={(event) => {
                if (!(event.target as HTMLElement).closest('a, button, input')) {
                    openSet();
                }
            }}
            className={cn(
                'paper relative block cursor-pointer rounded-[4px] px-4 py-3 text-ink shadow-(--note-shadow)',
                set.is_featured && 'ring-2 ring-feature before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:rounded-l-[4px] before:bg-feature',
            )}
        >
            {set.is_featured ? (
                <span className="block text-tag font-bold tracking-[0.05em] text-action-ink uppercase">
                    <span aria-hidden="true" className="text-feature">
                        ★
                    </span>{' '}
                    Featured
                </span>
            ) : null}
            <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                    <SetLink
                        set={set}
                        label={isPlanned ? `${set.name}, planned` : `${set.name}, ${set.jam?.name ?? ''}`}
                        className="block text-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        {set.name}
                    </SetLink>
                </span>
                {set.role === 'plays' ? (
                    <span className={cn(chip, 'flex-none bg-you-soft text-you-ink')}>
                        You're on {yourSongs.length} {yourSongs.length === 1 ? 'song' : 'songs'}
                    </span>
                ) : null}
            </span>
            <span className="mt-2 block">
                {set.jam === null ? (
                    <Fact Icon={TicketIcon} className="text-muted">
                        Not on a jam yet · {set.song_count} {set.song_count === 1 ? 'song' : 'songs'}
                    </Fact>
                ) : isUnderJam ? null : (
                    <>
                        <Fact Icon={TicketIcon}>{set.jam.name}</Fact>
                        <Fact Icon={CalendarIcon}>
                            <WhenLine set={set} jam={set.jam} />
                        </Fact>
                    </>
                )}
                <WhoRuns
                    owner={{ id: 'owner', name: set.run_by ?? '', isYou: set.role === 'runs' }}
                    collaborators={[
                        ...(set.role === 'helps' ? [{ id: 'you', name: 'you', isYou: true }] : []),
                        ...set.helpers.map((helper) => ({ id: helper, name: helper })),
                    ]}
                    canExpand={false}
                />
            </span>
            {songs.length > 0 ? (
                <ul aria-label={`${set.name} songs`} className="mt-2 border-t border-rule">
                    {songs.map((song) => {
                        const isOpen = openSongs.includes(song.id);

                        return (
                            <li key={song.id} className="border-b border-rule last:border-b-0">
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() => setOpenSongs(isOpen ? openSongs.filter((id) => id !== song.id) : [...openSongs, song.id])}
                                    className="flex min-h-11 w-full items-center gap-3 text-left text-body focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    <span className="min-w-0 flex-1 font-semibold">{song.title}</span>
                                    {set.role === 'plays' ? (
                                        <span className="max-w-[55%] flex-none text-right text-detail font-semibold text-you-ink">
                                            {listInWords(song.your_parts.map((part) => part.toLowerCase()))}
                                        </span>
                                    ) : isPlanned ? (
                                        <span className="max-w-[55%] flex-none text-right text-detail text-muted">
                                            {song.part_count === 0 ? 'no parts yet' : `${song.part_count} ${song.part_count === 1 ? 'part' : 'parts'}`}
                                        </span>
                                    ) : (
                                        <span
                                            className={cn(
                                                'max-w-[55%] flex-none text-right text-detail',
                                                song.free_parts.length > 0 ? 'font-semibold text-action-ink' : 'text-muted',
                                            )}
                                        >
                                            {freeSay(song.free_parts, song.part_count > 0)}
                                        </span>
                                    )}
                                    <ChevronDownIcon
                                        className={cn('size-4 flex-none text-muted transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')}
                                        aria-hidden="true"
                                    />
                                </button>
                                {isOpen ? <SongParts set={set} setSongId={song.id} /> : null}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <span className="mt-2 block text-body text-muted">No songs yet</span>
            )}
        </div>
    );
}

/** An opened song's notes, from its jam's sheet (or the planned set's page), working as they do there. */
function SongParts({ set, setSongId }: { set: ListedSet; setSongId: number }) {
    const sheetId = set.jam === null ? plannedSheetId(set.id) : set.jam.id;
    const planned = useQuery({ ...plannedSetOptions(set.id), enabled: set.jam === null });
    const scheduled = useQuery({ ...jamQueryOptions(set.jam?.id ?? 0), enabled: set.jam !== null });
    const { data: sheet, error } = set.jam === null ? planned : scheduled;
    const [open, setOpen] = useState<OpenLine | null>(null);
    useKeepTappedInPlace(open);
    const { offerUndo, tell } = useUndo();
    const signUp = useSignUp(sheetId, tell);
    const takeNameOff = useTakeNameOff(sheetId, tell);
    const unlessChanged = useUndoUnlessChanged(sheetId, tell);
    const shown = sheet?.sets.find((candidate) => candidate.id === set.id);
    const song = shown?.songs.find((candidate) => candidate.id === setSongId);

    let body: ReactNode;

    if (sheet === undefined) {
        body = error ? (
            <p className="pb-3 text-body text-muted">{messageOf(error, "Couldn't open the parts.")}</p>
        ) : (
            <Placeholder label={`Opening the parts`} rows={1} shape="person" className="pb-3" />
        );
    } else if (shown === undefined || song === undefined) {
        body = <p className="pb-3 text-body text-muted">Not on this set any more.</p>;
    } else if (song.slots.length === 0) {
        body = <p className="pb-3 text-body text-muted">No parts yet. Open the set to add some.</p>;
    } else {
        body = (
            <ul aria-label={`${song.title} parts`} className="arrive -mt-1">
                <SongOnSheet
                    jamId={sheetId}
                    set={shown}
                    song={song}
                    open={open}
                    onOpen={setOpen}
                    onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                    onTakeOff={(slot) => {
                        takeNameOff.mutate({ slotId: slot.id });
                        setOpen(null);
                        offerUndo({
                            message: `Removed you from ${slot.part.name.toLowerCase()} on ${song.title}`,
                            onUndo: unlessChanged(slot.id, null, () => signUp.mutate({ slotId: slot.id })),
                        });
                    }}
                    isTitleHidden
                />
            </ul>
        );
    }

    // Taps between the notes stay here rather than opening the set.
    return <div onClick={(event) => event.stopPropagation()}>{body}</div>;
}
