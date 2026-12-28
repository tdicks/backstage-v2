import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import { useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { cameFrom } from '@/components/BackLink';
import { PersonChip } from '@/components/PersonChip';
import { useUndo } from '@/components/UndoToast';
import { homeKeys } from '@/features/home/queries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { messageOf, sheetKeys, type JamSheet } from './queries';
import { field } from './SetLines';
import { Tray, TrayPair, TrayRow, TrayRows } from './Tray';
import { filledButton, plainButton } from '@/components/buttons';
import { peopleSearchOptions } from './setQueries';

type Door = NonNullable<JamSheet['door']>;

/** A chip that opens their card (agreed 2026-12-26); former members' chips stay plain. */
function ChipToCard({ person, title, isNotHere = false }: { person: Door['going'][number]; title?: string; isNotHere?: boolean }) {
    const chip = <PersonChip kind={person.kind} name={person.name} photoUrl={person.photo_url} isNotHere={isNotHere} />;

    if (person.kind === 'former') {
        return <span title={title}>{chip}</span>;
    }

    return (
        <Link
            to="/people/$personId"
            params={{ personId: person.id }}
            state={cameFrom('Back')}
            title={title}
            className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
            {chip}
        </Link>
    );
}

export type CheckInWrite =
    { kind: 'you-in' } | { kind: 'you-out' } | { kind: 'in'; personId: number } | { kind: 'out'; personId: number } | { kind: 'guest'; name: string };

/**
 * Checking in on the night. Every answer is the whole sheet, which goes straight into the cache.
 * Resolves with the person checked in (for a written-in guest, so Undo can take them off).
 */
export function useCheckIn(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['check-in', jamId],
        scope: { id: `check-in-${jamId}` },
        mutationFn: async (change: CheckInWrite): Promise<{ sheet: JamSheet; personId: number | null }> => {
            await ensureCsrfCookie();
            const jam = { jam: jamId };

            switch (change.kind) {
                case 'you-in':
                    return { sheet: unwrap(await api.PUT('/jams/{jam}/here', { params: { path: jam } })).data, personId: null };
                case 'you-out':
                    return { sheet: unwrap(await api.DELETE('/jams/{jam}/here', { params: { path: jam } })).data, personId: null };
                case 'in':
                    return {
                        sheet: unwrap(await api.PUT('/jams/{jam}/here/{person}', { params: { path: { ...jam, person: change.personId } } })).data,
                        personId: change.personId,
                    };
                case 'out':
                    return {
                        sheet: unwrap(await api.DELETE('/jams/{jam}/here/{person}', { params: { path: { ...jam, person: change.personId } } })).data,
                        personId: change.personId,
                    };
                case 'guest': {
                    const body = unwrap(await api.POST('/jams/{jam}/here/guests', { params: { path: jam }, body: { name: change.name } }));
                    const meta = (body as unknown as { meta?: { person_id?: number } }).meta;

                    return { sheet: body.data, personId: meta?.person_id ?? null };
                }
            }
        },
        onSuccess: ({ sheet }) => {
            queryClient.setQueryData(sheetKeys.jam(jamId), sheet);
        },
        onError: (error) => onProblem(messageOf(error, "Couldn't save that.")),
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
            void queryClient.invalidateQueries({ queryKey: homeKeys.home() });
        },
    });
}

/**
 * On the night, in place of "Are you going?": "Are you here?" with one button, then "You're here
 * · 19:46" with "Not here". Shows from an hour before the start until the jam finishes.
 */
export function AreYouHere({ sheet }: { sheet: JamSheet }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(sheet.id, tell);
    const write = (change: CheckInWrite) => checkIn.mutateAsync(change).catch(() => null);

    if (sheet.your_check_in !== null) {
        return (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="group" aria-label="Are you here?">
                <span className="inline-flex items-center gap-1.5 font-semibold text-you-ink">
                    <CheckIcon className="size-4" aria-hidden="true" />
                    You’re here · {sheet.your_check_in}
                </span>
                {sheet.abilities.check_in ? (
                    <button
                        type="button"
                        className="ml-auto min-h-11 text-body font-semibold text-muted underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink"
                        onClick={() => {
                            void write({ kind: 'you-out' });
                            offerUndo({ message: "Took you off who's here", onUndo: () => void write({ kind: 'you-in' }) });
                        }}
                    >
                        Not here
                    </button>
                ) : null}
            </div>
        );
    }

    if (!sheet.abilities.check_in) {
        return null;
    }

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="group" aria-label="Are you here?">
            <p className="min-w-40 flex-1 text-body">
                <span className="block font-semibold">Are you here?</span>
                <span className="text-muted">So whoever runs a set knows you’re in the room.</span>
            </p>
            <button
                type="button"
                className="min-h-11 rounded-[3px] bg-action px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                onClick={() => {
                    void write({ kind: 'you-in' });
                    offerUndo({ message: `You’re checked in at ${sheet.name}`, onUndo: () => void write({ kind: 'you-out' }) });
                }}
            >
                I’m here
            </button>
        </div>
    );
}

function hereInWords(door: Door): string {
    const isYouHere = door.here.some((entry) => entry.person.kind === 'you');
    const count = door.here.length;

    if (count === 0) {
        return 'Nobody’s checked in yet';
    }

    if (count === 1 && isYouHere) {
        return 'Just you so far';
    }

    if (isYouHere) {
        const others = count - 1;

        return `You and ${others} ${others === 1 ? 'other' : 'others'}`;
    }

    return `${count} here`;
}

/**
 * Who's here, on the night: a line with a count that opens to who's checked in and who said
 * they're going but hasn't yet. Every chip opens the person's card; tapping a name never checks
 * anyone in or out (agreed 2026-12-27). The host and admins check people in and out with the
 * buttons under the chips; anyone can write a guest in.
 */
export function WhosHere({ sheet, isAlwaysOpen = false }: { sheet: JamSheet; isAlwaysOpen?: boolean }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(sheet.id, tell);
    const write = (change: CheckInWrite) => checkIn.mutateAsync(change).catch(() => null);
    const [isOpenHere, setIsOpen] = useState(false);
    // On the run sheet it's its own section, always open (agreed 2026-12-27).
    const isOpen = isAlwaysOpen || isOpenHere;
    const [adding, setAdding] = useState<'member' | 'out' | 'guest' | null>(null);
    const door = sheet.door;
    const canCheckIn = sheet.abilities.check_in_others;
    // Anyone can write in a guest (agreed 2026-12-27, mock-up https://claude.ai/artifact/A5Dqc3XdBumvL53hK9pYGd);
    // members check themselves in, so checking members in and out stays with the host and admins.
    const canWriteInGuest = canCheckIn || sheet.abilities.write_in_guest;

    if (door === null) {
        return null;
    }

    const checkInPerson = (personId: number, name: string) => {
        void write({ kind: 'in', personId });
        offerUndo({ message: `Checked ${name} in`, onUndo: () => void write({ kind: 'out', personId }) });
    };

    const othersHere = door.here.filter((entry) => entry.person.kind !== 'you');

    const checkOutPerson = (personId: number, name: string) => {
        void write({ kind: 'out', personId });
        offerUndo({ message: `Took ${name} off who's here`, onUndo: () => void write({ kind: 'in', personId }) });
    };

    return (
        <div className="flex flex-col gap-2">
            {isAlwaysOpen ? null : (
                <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex min-h-11 items-center gap-2 text-left text-body font-semibold focus-visible:outline-2 focus-visible:outline-ink"
                >
                    {hereInWords(door)}
                    <span className="ml-auto font-normal text-muted">
                        Who's here
                        <ChevronDownIcon
                            className={cn('ml-0.5 inline size-5 align-[-4px] transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')}
                            aria-hidden="true"
                        />
                    </span>
                </button>
            )}
            {isOpen ? (
                <div className="flex flex-col gap-2" role="group" aria-label="Who's here">
                    <h3 className="text-tag tracking-wide text-muted uppercase">Here · {door.here.length}</h3>
                    <ul className="flex flex-wrap gap-1.5" aria-label="Here">
                        {door.here.map(({ person, at }) => (
                            <li key={person.id}>
                                <ChipToCard person={person} title={`Here since ${at}`} />
                            </li>
                        ))}
                        {door.here.length === 0 ? <li className="text-body text-muted">Nobody yet.</li> : null}
                    </ul>
                    {door.going.length > 0 ? (
                        <>
                            <h3 className="mt-1 text-tag tracking-wide text-muted uppercase">Coming, not here yet · {door.going.length}</h3>
                            <ul className="flex flex-wrap gap-1.5" aria-label="Coming, not here yet">
                                {door.going.map((person) => (
                                    <li key={person.id}>
                                        <ChipToCard person={person} isNotHere />
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : null}
                    {canWriteInGuest ? (
                        <div className="mt-1 flex flex-wrap gap-2">
                            {canCheckIn ? (
                                <button
                                    type="button"
                                    aria-expanded={adding === 'member'}
                                    data-tray-opener=""
                                    className={cn(addButton)}
                                    onClick={() => setAdding(adding === 'member' ? null : 'member')}
                                >
                                    + Check someone in
                                </button>
                            ) : null}
                            {canCheckIn && (othersHere.length > 0 || adding === 'out') ? (
                                <button
                                    type="button"
                                    aria-expanded={adding === 'out'}
                                    data-tray-opener=""
                                    className={cn(addButton)}
                                    onClick={() => setAdding(adding === 'out' ? null : 'out')}
                                >
                                    − Check someone out
                                </button>
                            ) : null}
                            <button
                                type="button"
                                aria-expanded={adding === 'guest'}
                                data-tray-opener=""
                                className={cn(addButton)}
                                onClick={() => setAdding(adding === 'guest' ? null : 'guest')}
                            >
                                + Write in a guest
                            </button>
                        </div>
                    ) : null}
                    {adding === 'member' ? (
                        <CheckSomeoneInLine
                            jamId={sheet.id}
                            exclude={door.here.map((entry) => entry.person.id)}
                            going={door.going.filter((person) => person.kind !== 'you' && person.kind !== 'former')}
                            onPick={(person) => checkInPerson(person.id, person.name)}
                        />
                    ) : null}
                    {adding === 'out' ? (
                        <Tray label="Check someone out" pointAt="opener">
                            <TrayRows>
                                {othersHere.map(({ person, at }) => (
                                    <TrayRow
                                        key={person.id}
                                        mark="−"
                                        label={`Check ${person.name} out`}
                                        title={`Check ${person.name} out`}
                                        detail={`Here since ${at}`}
                                        onClick={() => {
                                            setAdding(null);
                                            checkOutPerson(person.id, person.name);
                                        }}
                                    />
                                ))}
                                {othersHere.length === 0 ? <li className="py-3 text-body text-muted">Nobody else is here.</li> : null}
                            </TrayRows>
                        </Tray>
                    ) : null}
                    {adding === 'guest' ? (
                        <WriteInGuestLine
                            onWrite={(name) => {
                                void write({ kind: 'guest', name }).then((result) => {
                                    const personId = result?.personId;

                                    if (personId) {
                                        offerUndo({ message: `Wrote ${name} in`, onUndo: () => void write({ kind: 'out', personId }) });
                                    }
                                });
                                setAdding(null);
                            }}
                            onClose={() => setAdding(null)}
                        />
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

const addButton =
    'inline-flex min-h-10 items-center rounded-[3px] border-[1.5px] border-dashed border-action-quiet px-3 text-detail font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** Who's going but not here yet comes first, with no typing; any other member is found by name. */
function CheckSomeoneInLine({
    jamId,
    exclude,
    going,
    onPick,
}: {
    jamId: number;
    exclude: number[];
    going: Door['going'];
    onPick: (person: { id: number; name: string }) => void;
}) {
    const [search, setSearch] = useState('');
    const { data: people = [] } = useQuery(peopleSearchOptions(search, jamId));
    const inputId = useId();
    const found = people.filter((person) => !exclude.includes(person.id));

    // Going first, then maybe, then who hasn't said, then not going.
    const rank = { coming: 0, maybe: 1, null: 2, not_coming: 3 } as const;
    // Check-in is open, so other people are "coming" (agreed 2026-12-28).
    const said = { coming: 'Coming', maybe: 'Maybe', not_coming: 'Not coming' } as const;
    const sorted = [...found].sort((one, other) => rank[one.attendance ?? 'null'] - rank[other.attendance ?? 'null']);

    return (
        <Tray label="Check someone in" pointAt="opener">
            <label htmlFor={inputId} className="sr-only">
                Type a member's name
            </label>
            <input
                id={inputId}
                autoFocus
                value={search}
                placeholder="Type a name"
                onChange={(event) => setSearch(event.target.value)}
                className={cn(field, 'my-2')}
            />
            {search.trim().length < 2 && going.length > 0 ? (
                <TrayRows label="Coming">
                    {going.map((person) => (
                        <TrayRow
                            key={person.id}
                            mark={person.name.trim().charAt(0).toUpperCase()}
                            tone="others"
                            label={`Check ${person.name} in`}
                            title={person.name}
                            detail="Coming"
                            onClick={() => onPick(person)}
                        />
                    ))}
                </TrayRows>
            ) : null}
            {search.trim().length >= 2 ? (
                <TrayRows label="Members">
                    {sorted.map((person) => (
                        <TrayRow
                            key={person.id}
                            mark={person.name.trim().charAt(0).toUpperCase()}
                            tone={person.attendance === 'coming' ? 'others' : 'plain'}
                            isDim={person.attendance === 'not_coming'}
                            label={`Check ${person.name} in`}
                            title={person.name}
                            detail={person.attendance ? said[person.attendance] : 'Hasn’t said'}
                            onClick={() => {
                                onPick(person);
                                setSearch('');
                            }}
                        />
                    ))}
                    {found.length === 0 ? <li className="py-2 text-body text-muted">No members called that.</li> : null}
                </TrayRows>
            ) : null}
        </Tray>
    );
}

function WriteInGuestLine({ onWrite, onClose }: { onWrite: (name: string) => void; onClose: () => void }) {
    const [name, setName] = useState('');
    const inputId = useId();
    const trimmed = name.trim();

    return (
        <Tray label="Write in a guest" pointAt="opener">
            <label htmlFor={inputId} className="sr-only">
                Guest's name
            </label>
            <input
                id={inputId}
                autoFocus
                value={name}
                placeholder="Their name"
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && trimmed !== '') {
                        onWrite(trimmed);
                    }
                }}
                className={cn(field, 'mt-2')}
            />
            <TrayPair>
                <button type="button" onClick={onClose} className={plainButton}>
                    Cancel
                </button>
                <button type="button" disabled={trimmed === ''} onClick={() => onWrite(trimmed)} className={cn(filledButton, 'disabled:opacity-55')}>
                    {trimmed === '' ? 'Check in' : `Check ${trimmed} in`}
                </button>
            </TrayPair>
        </Tray>
    );
}

/** "6 here · 3 going": the count beside the run sheet's Who's here heading. */
export function hereCountInWords(door: Door): string {
    return [`${door.here.length} here`, door.going.length > 0 ? `${door.going.length} going` : null].filter(Boolean).join(' · ');
}
