import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckIcon } from '@heroicons/react/20/solid';
import { useId, useState } from 'react';
import { PersonChip } from '@/components/PersonChip';
import { useUndo } from '@/components/UndoToast';
import { homeKeys } from '@/features/home/queries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { messageOf, sheetKeys, type JamSheet } from './queries';
import { field, Line, LineButton, match } from './SetLines';
import { peopleSearchOptions } from './setQueries';

type Door = NonNullable<JamSheet['door']>;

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
 * · 19:46" with "Not here after all". Shows from an hour before the start until the jam finishes.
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
                        className="ml-auto min-h-11 text-sm font-semibold text-muted underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink"
                        onClick={() => {
                            void write({ kind: 'you-out' });
                            offerUndo({ message: "Took you off who's here", onUndo: () => void write({ kind: 'you-in' }) });
                        }}
                    >
                        Not here after all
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
            <p className="min-w-40 flex-1 text-sm">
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
 * they're going but hasn't yet. The host and admins can check people in and out from it, check
 * in someone by name, and write a guest in.
 */
export function WhosHere({ sheet }: { sheet: JamSheet }) {
    const { offerUndo, tell } = useUndo();
    const checkIn = useCheckIn(sheet.id, tell);
    const write = (change: CheckInWrite) => checkIn.mutateAsync(change).catch(() => null);
    const [isOpen, setIsOpen] = useState(false);
    const [adding, setAdding] = useState<'member' | 'guest' | null>(null);
    const door = sheet.door;
    const canCheckIn = sheet.abilities.check_in_others;

    if (door === null) {
        return null;
    }

    const checkInPerson = (personId: number, name: string) => {
        void write({ kind: 'in', personId });
        offerUndo({ message: `Checked ${name} in`, onUndo: () => void write({ kind: 'out', personId }) });
    };

    const checkOutPerson = (personId: number, name: string) => {
        void write({ kind: 'out', personId });
        offerUndo({ message: `Took ${name} off who's here`, onUndo: () => void write({ kind: 'in', personId }) });
    };

    return (
        <div className="flex flex-col gap-2">
            <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(!isOpen)}
                className="flex min-h-11 items-center gap-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ink"
            >
                {hereInWords(door)}
                <span className="ml-auto font-normal text-muted">
                    Who's here <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                </span>
            </button>
            {isOpen ? (
                <div className="flex flex-col gap-2" role="group" aria-label="Who's here">
                    <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Here · {door.here.length}</h3>
                    <ul className="flex flex-wrap gap-1.5" aria-label="Here">
                        {door.here.map(({ person, at }) => (
                            <li key={person.id}>
                                {canCheckIn ? (
                                    <button
                                        type="button"
                                        aria-label={`Take ${person.kind === 'you' ? 'yourself' : person.name} off who's here`}
                                        onClick={() => (person.kind === 'you' ? void write({ kind: 'you-out' }) : checkOutPerson(person.id, person.name))}
                                        className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                    >
                                        <PersonChip kind={person.kind} name={person.name} />
                                    </button>
                                ) : (
                                    <span title={`Here since ${at}`}>
                                        <PersonChip kind={person.kind} name={person.name} />
                                    </span>
                                )}
                            </li>
                        ))}
                        {door.here.length === 0 ? <li className="text-sm text-muted">Nobody yet.</li> : null}
                    </ul>
                    {door.going.length > 0 ? (
                        <>
                            <h3 className="mt-1 text-xs font-semibold tracking-wide text-muted uppercase">Going, not here yet · {door.going.length}</h3>
                            <ul className="flex flex-wrap gap-1.5" aria-label="Going, not here yet">
                                {door.going.map((person) =>
                                    canCheckIn && person.kind !== 'you' ? (
                                        <li key={person.id}>
                                            <button
                                                type="button"
                                                aria-label={`Check ${person.name} in`}
                                                onClick={() => checkInPerson(person.id, person.name)}
                                                className="rounded-full opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                            >
                                                <PersonChip kind={person.kind} name={person.name} />
                                            </button>
                                        </li>
                                    ) : (
                                        <li key={person.id} className="opacity-70">
                                            <PersonChip kind={person.kind} name={person.name} />
                                        </li>
                                    ),
                                )}
                            </ul>
                        </>
                    ) : null}
                    {canCheckIn && adding === null ? (
                        <div className="mt-1 flex flex-wrap gap-2">
                            <button type="button" className={cn(addButton)} onClick={() => setAdding('member')}>
                                + Check someone in
                            </button>
                            <button type="button" className={cn(addButton)} onClick={() => setAdding('guest')}>
                                + Write in a guest
                            </button>
                        </div>
                    ) : null}
                    {adding === 'member' ? (
                        <CheckSomeoneInLine
                            jamId={sheet.id}
                            exclude={door.here.map((entry) => entry.person.id)}
                            onPick={(person) => checkInPerson(person.id, person.name)}
                            onClose={() => setAdding(null)}
                        />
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
    'inline-flex min-h-10 items-center rounded-[3px] border-[1.5px] border-dashed border-action-quiet px-3 text-[13px] font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function CheckSomeoneInLine({
    jamId,
    exclude,
    onPick,
    onClose,
}: {
    jamId: number;
    exclude: number[];
    onPick: (person: { id: number; name: string }) => void;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const { data: people = [] } = useQuery(peopleSearchOptions(search, jamId));
    const inputId = useId();
    const found = people.filter((person) => !exclude.includes(person.id));

    return (
        <Line label="Check someone in">
            <label htmlFor={inputId} className="sr-only">
                Type a member's name
            </label>
            <input id={inputId} autoFocus value={search} placeholder="Type a name" onChange={(event) => setSearch(event.target.value)} className={field} />
            {search.trim().length >= 2 ? (
                <ul className="flex w-full flex-col gap-1" aria-label="Members">
                    {found.map((person) => (
                        <li key={person.id}>
                            <button
                                type="button"
                                className={match}
                                onClick={() => {
                                    onPick(person);
                                    setSearch('');
                                }}
                            >
                                <span className="font-semibold">{person.name}</span>
                                <span className="text-muted">Check in</span>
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

function WriteInGuestLine({ onWrite, onClose }: { onWrite: (name: string) => void; onClose: () => void }) {
    const [name, setName] = useState('');
    const inputId = useId();
    const trimmed = name.trim();

    return (
        <Line label="Write in a guest">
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
                className={field}
            />
            {trimmed !== '' ? (
                <LineButton tone="go" onClick={() => onWrite(trimmed)}>
                    Check {trimmed} in
                </LineButton>
            ) : null}
            <LineButton onClick={onClose}>Cancel</LineButton>
        </Line>
    );
}
