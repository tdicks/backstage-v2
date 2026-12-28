import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { CalendarIcon, UserIcon } from '@heroicons/react/24/outline';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Fragment, useState } from 'react';
import { cameFrom } from '@/components/BackLink';
import { DeskHeading } from '@/components/DeskHeading';
import { Fact } from '@/components/Fact';
import { FilterPills } from '@/components/FilterPills';
import { PersonFace } from '@/components/PersonFace';
import { PersonLink } from '@/components/PersonLink';
import { Placeholder } from '@/components/Placeholder';
import { Slot } from '@/components/Slot';
import { useUndo } from '@/components/UndoToast';
import { useHomeWrite } from '@/features/home/queries';
import { messageOf } from '@/features/sheet/queries';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { openPartsQueryOptions, type OpenParts, type OpenSet, type OpenSlot, type OpenSong } from './queries';

export type PartsOrder = 'jam' | 'most' | 'fewest';

const orders: { order: PartsOrder; label: string }[] = [
    { order: 'jam', label: 'By jam' },
    { order: 'most', label: 'Most people' },
    { order: 'fewest', label: 'Fewest people' },
];

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The sets and songs left once a part is picked: "Your parts" (`null`) is every part you play. */
export function filteredSets(data: OpenParts, partId: number | null): OpenSet[] {
    const yours = new Set(data.parts.filter((part) => part.is_yours).map((part) => part.id));
    const matches = (slot: OpenSlot) => (partId === null ? yours.size === 0 || yours.has(slot.part_id) : slot.part_id === partId);

    return data.sets
        .map((set) => ({
            ...set,
            songs: set.songs.map((song) => ({ ...song, open: song.open.filter(matches) })).filter((song) => song.open.length > 0),
        }))
        .filter((set) => set.songs.length > 0);
}

/** Most people: the sets nearly there first, to fill them (agreed 2026-12-28). Ties keep jam order. */
export function orderedSets(sets: OpenSet[], order: PartsOrder): OpenSet[] {
    if (order === 'jam') {
        return sets;
    }

    return [...sets].sort((a, b) => (order === 'most' ? b.people.length - a.people.length : a.people.length - b.people.length));
}

/**
 * Parts you could play (agreed 2026-12-28, mock-up https://claude.ai/artifact/BjtoEmaR47L5eE58McgwNF):
 * a card per set with everyone on it once, then its songs with the sheet's free-part notes. Tapping
 * a note signs you up with Undo; it turns to your "✓ You" and nothing moves or goes until you next
 * open the page.
 */
export function PartsView({
    part,
    order,
    onChange,
}: {
    part: number | null;
    order: PartsOrder;
    onChange: (next: { part: number | null; order: PartsOrder }) => void;
}) {
    const { data, isPending } = useQuery(openPartsQueryOptions());
    const [isChoosingOrder, setIsChoosingOrder] = useState(false);
    // Parts you've taken while here: they stay put as "You" (slot id → its version now, for Undo).
    const [taken, setTaken] = useState<Record<number, number>>({});
    const write = useHomeWrite();
    const { tell, offerUndo } = useUndo();

    if (isPending || data === undefined) {
        return <Placeholder label="Finding parts" rows={3} shape="card" />;
    }

    const yourParts = data.parts.filter((each) => each.is_yours);
    const chosen = data.parts.some((each) => each.id === part) ? part : null;
    const sets = orderedSets(filteredSets(data, chosen), order);
    const partsCount = sets.reduce((sum, set) => sum + set.songs.reduce((songs, song) => songs + song.open.length, 0), 0);
    const isByJam = order === 'jam';
    const orderLabel = orders.find((each) => each.order === order)?.label ?? 'By jam';

    const signUp = (set: OpenSet, song: OpenSong, slot: OpenSlot) => {
        const jamId = set.jam?.id ?? null;

        write.mutate(
            { kind: 'sign-up', slotId: slot.slot_id, version: slot.version, jamId },
            {
                onSuccess: (updated) => {
                    setTaken((was) => ({ ...was, [slot.slot_id]: updated.version }));
                    offerUndo({
                        message: `You're on ${slot.part.toLowerCase()} for ${song.title}`,
                        onUndo: () =>
                            write.mutate(
                                { kind: 'take-off', slotId: slot.slot_id, version: updated.version, jamId },
                                {
                                    onSuccess: (back) => {
                                        slot.version = back.version;
                                        setTaken(({ [slot.slot_id]: _gone, ...rest }) => rest);
                                    },
                                },
                            ),
                    });
                },
                onError: (error) => tell(messageOf(error, "Couldn't put your name down. Try again.")),
            },
        );
    };

    const card = (set: OpenSet) => <SetCardWithParts key={set.id} set={set} isJamShown={!isByJam} taken={taken} onSignUp={signUp} isBusy={write.isPending} />;

    const onJams = sets.filter((set) => set.jam !== null);
    const looking = sets.filter((set) => set.jam === null);

    return (
        <>
            <FilterPills
                label="Parts"
                pills={[
                    ...(yourParts.length > 0
                        ? [{ value: 'yours', label: 'Your parts', count: yourParts.reduce((sum, each) => sum + each.open, 0) }]
                        : [{ value: 'yours', label: 'All parts' }]),
                    ...data.parts.map((each, index) => ({
                        value: String(each.id),
                        label: each.name,
                        count: each.open,
                        isAfterRule: yourParts.length > 0 && !each.is_yours && (index === 0 || data.parts[index - 1]?.is_yours === true),
                    })),
                ]}
                value={chosen === null ? 'yours' : String(chosen)}
                onChange={(value) => onChange({ part: value === 'yours' ? null : Number(value), order })}
            />
            {sets.length > 0 ? (
                <>
                    <div className="-mt-1 flex min-h-11 items-center justify-between gap-3 text-detail text-desk-ink">
                        <span className="text-desk-muted">
                            {counted(sets.length, 'set', 'sets')} · {counted(partsCount, 'part', 'parts')}
                        </span>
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
                                        onChange({ part: chosen, order: each.order });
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
            ) : (
                <p className="paper rounded-[4px] px-4 py-4 text-body text-muted">No open parts right now.</p>
            )}
            {isByJam ? (
                <>
                    {byJam(onJams).map((group) => (
                        <section key={group.jamId} aria-label={group.heading} className="flex flex-col gap-2">
                            <DeskHeading>{group.heading}</DeskHeading>
                            {group.sets.map(card)}
                        </section>
                    ))}
                    {looking.length > 0 ? (
                        <section aria-labelledby="looking" className="mt-3 flex flex-col gap-2 border-t border-desk-muted/20 pt-4">
                            <h2 id="looking" className="text-section text-desk-ink">
                                Looking for performers
                            </h2>
                            <p className="-mt-1 text-detail text-desk-muted">Not on a jam yet. You go with the set when it's put on one.</p>
                            {looking.map(card)}
                        </section>
                    ) : null}
                </>
            ) : (
                <div className="flex flex-col gap-2">{sets.map(card)}</div>
            )}
        </>
    );
}

/** Sets on jams, a group per jam in the order they came: "Friday jam · Thu 31 Dec". */
function byJam(sets: OpenSet[]): { jamId: number; heading: string; sets: OpenSet[] }[] {
    const groups: { jamId: number; heading: string; sets: OpenSet[] }[] = [];

    for (const set of sets) {
        const jam = set.jam!;
        const last = groups.at(-1);

        if (last?.jamId === jam.id) {
            last.sets.push(set);
        } else {
            groups.push({ jamId: jam.id, heading: `${jam.name} · ${jamDate(jam.starts_on)}`, sets: [set] });
        }
    }

    return groups;
}

function SetCardWithParts({
    set,
    isJamShown,
    taken,
    onSignUp,
    isBusy,
}: {
    set: OpenSet;
    isJamShown: boolean;
    taken: Record<number, number>;
    onSignUp: (set: OpenSet, song: OpenSong, slot: OpenSlot) => void;
    isBusy: boolean;
}) {
    return (
        <article aria-label={set.name} className="paper rounded-[4px] px-4 pt-3 pb-1">
            {/* The name and facts are one tap to the set's page; the names below open their cards. */}
            <Link
                to="/sets/$setId"
                params={{ setId: set.id }}
                state={cameFrom('Parts')}
                className="-mx-1 flex min-h-11 items-start justify-between gap-2 rounded-[2px] px-1 focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="min-w-0">
                    <span className="block text-heading">{set.name}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-3 text-muted [&>span]:mt-0 [&>span]:text-detail">
                        {set.run_by ? <Fact Icon={UserIcon}>{set.run_by.name}</Fact> : null}
                        {isJamShown ? (
                            <Fact Icon={CalendarIcon}>{set.jam ? `${set.jam.name}, ${jamDate(set.jam.starts_on)}` : 'Looking for performers'}</Fact>
                        ) : null}
                    </span>
                </span>
                <ChevronRightIcon className="mt-0.5 size-5 flex-none text-muted" aria-hidden="true" />
            </Link>
            {set.people.length > 0 ? (
                <ul aria-label={`On ${set.name}`} className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-detail">
                    {set.people.map((person) => (
                        <li key={person.id} className="flex items-center gap-1.5">
                            <PersonFace name={person.name} photoUrl={person.photo_url} className="size-6 text-tag" />
                            <PersonLink personId={person.id} from="Parts">
                                {person.name}
                            </PersonLink>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-2 text-detail text-muted">Nobody on it yet</p>
            )}
            <ul aria-label={`Songs in ${set.name}`} className="mt-2">
                {set.songs.map((song) => (
                    <li key={song.id} className="flex items-center justify-between gap-3 border-t border-rule py-2">
                        <span className="min-w-0">
                            <b className="block font-semibold">{song.title}</b>
                            <span className="text-detail text-muted">{song.artist}</span>
                        </span>
                        <span className="flex flex-none gap-1.5">
                            {song.open.map((slot) => (
                                <Fragment key={slot.slot_id}>
                                    {slot.slot_id in taken ? (
                                        <Slot part={slot.part} shortPart={slot.short_part} state="you" className="min-w-[4.5rem]" />
                                    ) : (
                                        <Slot
                                            part={slot.part}
                                            shortPart={slot.short_part}
                                            state="free"
                                            actionLabel={`Sign up for ${slot.part.toLowerCase()} on ${song.title}`}
                                            onPress={isBusy ? undefined : () => onSignUp(set, song, slot)}
                                            className="min-w-[4.5rem]"
                                        />
                                    )}
                                </Fragment>
                            ))}
                        </span>
                    </li>
                ))}
            </ul>
        </article>
    );
}
