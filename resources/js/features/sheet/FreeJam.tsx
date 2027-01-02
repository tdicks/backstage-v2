import { MinusIcon, PlusIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useId, useState, type FormEvent } from 'react';
import { filledButton, plainButton } from '@/components/buttons';
import { PersonFace } from '@/components/PersonFace';
import { PersonLink } from '@/components/PersonLink';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { clockTime } from '@/lib/dates';
import type { JamSheet, SheetSet } from './queries';
import { peopleSearchOptions, type Member } from './setQueries';
import { freeJamLength, freeJamTimeLeft, isFreeJam, seesEstimates } from './tonight';
import { useTonight } from './tonightQueries';

/**
 * Free jams (user decision 2027-01-02, mock-up https://claude.ai/artifact/FhzqNMG2stYsT1C9d15KyX):
 * the host and admins add one to the running order like a set, with a name and a length and no
 * songs. It goes on stage with Start, and Finished records how long it really ran.
 */
export type FreeJamSet = SheetSet & { free_jam: NonNullable<SheetSet['free_jam']> };

/** 15 minutes to start, 5 to 60 in fives (user decision 2027-01-02). */
export const freeJamMinutes = { start: 15, least: 5, most: 60, step: 5 };

/** Up to 140 characters of description, 500 of notes and 12 people playing (user decision 2027-01-02). */
export const freeJamLimits = { description: 140, notes: 500, players: 12 };

/** Someone playing: a person from the app, or a written-in name with no person. */
export type FreeJamPlayerChoice = { person_id: number | null; name: string | null };

/** Everything the form says about a free jam. An empty name is just "Free jam". */
export type FreeJamDetails = { name: string | null; minutes: number; description: string | null; notes: string | null; players: FreeJamPlayerChoice[] };

/** A free jam as it is now, for Undo. */
export function detailsOf(set: FreeJamSet): FreeJamDetails {
    return {
        name: set.name,
        minutes: set.free_jam.minutes,
        description: set.description,
        notes: set.free_jam.notes,
        players: set.free_jam.players.map((player) => (player.person ? { person_id: player.person.id, name: null } : { person_id: null, name: player.name })),
    };
}

/** The small lilac "Free jam" tag on its row and card. */
export function FreeJamTag() {
    return <span className="rounded-[3px] bg-free-jam-soft! px-1.5 text-tag font-bold text-free-jam-ink ring-1 ring-free-jam-ink/25">Free jam</span>;
}

/** Adding, changing and taking out free jams, each with Undo. */
export function useFreeJams(sheet: JamSheet) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(sheet.id, tell);
    const write = (change: Parameters<typeof night.mutateAsync>[0]) => night.mutateAsync(change).catch(() => null);

    const add = (details: FreeJamDetails, start = false) =>
        write({ kind: 'add-free-jam', details, start }).then((answer) => {
            const added = answer?.sheet.sets.filter(isFreeJam).sort((a, b) => b.id - a.id)[0];

            if (answer && added) {
                offerUndo({
                    message: start ? `${added.name} is on` : `Added ${added.name} to the order`,
                    onUndo: () =>
                        void (async () => {
                            if (start && (await write({ kind: 'clear-stage' })) === null) {
                                return;
                            }

                            await write({ kind: 'remove-free-jam', setId: added.id });
                        })(),
                });
            }

            return answer !== null;
        });

    const update = (set: FreeJamSet, details: FreeJamDetails) =>
        write({ kind: 'update-free-jam', setId: set.id, details }).then((answer) => {
            if (answer) {
                const was = detailsOf(set);
                offerUndo({
                    message: `Changed ${details.name ?? 'Free jam'}`,
                    onUndo: () => void write({ kind: 'update-free-jam', setId: set.id, details: was }),
                });
            }

            return answer !== null;
        });

    const remove = (set: FreeJamSet) =>
        void write({ kind: 'remove-free-jam', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Removed ${set.name}`, onUndo: () => void write({ kind: 'restore-free-jam', setId: set.id }) }),
        );

    return { add, update, remove, isPending: night.isPending };
}

/**
 * A free jam's name and length, and optionally a description, who's playing and notes (mock-up
 * https://claude.ai/artifact/KgisKFAVkw4MEKBB7EFfd2): "+ Free jam" in the order, the empty
 * stage's Free jam, and Edit. An empty name is just "Free jam".
 */
export function FreeJamForm({
    jamId,
    set,
    action,
    isSaving,
    onSave,
    onCancel,
}: {
    jamId: number;
    /** The free jam being changed; none for a new one. */
    set?: FreeJamSet;
    /** "Add to the order", "Start free jam" or "Save". */
    action: string;
    isSaving: boolean;
    onSave: (details: FreeJamDetails) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(set && set.name !== 'Free jam' ? set.name : '');
    const [minutes, setMinutes] = useState(set?.free_jam.minutes ?? freeJamMinutes.start);
    const [description, setDescription] = useState(set?.description ?? '');
    const [notes, setNotes] = useState(set?.free_jam.notes ?? '');
    const [players, setPlayers] = useState<ShownPlayer[]>(
        () =>
            set?.free_jam.players.map((player) => ({
                person_id: player.person?.id ?? null,
                name: player.person ? null : player.name,
                shown: player.name,
                photoUrl: player.person?.photo_url ?? null,
            })) ?? [],
    );
    const text = (value: string) => (value.trim() === '' ? null : value.trim());
    const step = (by: number) => setMinutes(Math.min(freeJamMinutes.most, Math.max(freeJamMinutes.least, minutes + by)));
    const stepper =
        'grid h-10 w-11 place-items-center rounded-[3px] border border-line bg-surface text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-35';

    const save = (event: FormEvent) => {
        event.preventDefault();

        if (!isSaving) {
            onSave({
                name: text(name),
                minutes,
                description: text(description),
                notes: text(notes),
                players: players.map(({ person_id, name: writtenIn }) => ({ person_id, name: writtenIn })),
            });
        }
    };

    return (
        <form
            aria-label={set ? `Change ${set.name}` : 'New free jam'}
            onSubmit={save}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    onCancel();
                }
            }}
            className="paper flex flex-col gap-3 rounded-[4px] bg-free-jam-soft! px-4 py-3 text-ink"
        >
            <label className="flex flex-col gap-1 text-detail font-bold">
                Name
                <input
                    autoFocus
                    value={name}
                    maxLength={60}
                    placeholder="Free jam"
                    onChange={(event) => setName(event.target.value)}
                    className={freeJamField}
                />
            </label>
            <label className="flex flex-col gap-1 text-detail font-bold">
                <span>
                    Description <span className="font-normal text-muted">Optional · on the venue screen and the sheet</span>
                </span>
                <input
                    value={description}
                    maxLength={freeJamLimits.description}
                    onChange={(event) => setDescription(event.target.value)}
                    className={freeJamField}
                />
            </label>
            <FreeJamPlayersField jamId={jamId} players={players} onChange={setPlayers} />
            <label className="flex flex-col gap-1 text-detail font-bold">
                <span>
                    Notes <span className="font-normal text-muted">Optional · only hosts and admins see these</span>
                </span>
                <textarea
                    rows={2}
                    value={notes}
                    maxLength={freeJamLimits.notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className={cn(freeJamField, 'resize-none py-2')}
                />
            </label>
            <div className="flex flex-col gap-1">
                <span id="free-jam-length" className="text-detail font-bold">
                    How long
                </span>
                <div role="group" aria-labelledby="free-jam-length" className="flex items-center gap-3">
                    <button
                        type="button"
                        aria-label="5 minutes shorter"
                        disabled={minutes <= freeJamMinutes.least}
                        onClick={() => step(-freeJamMinutes.step)}
                        className={stepper}
                    >
                        <MinusIcon className="size-5" aria-hidden="true" />
                    </button>
                    <output aria-live="polite" className="min-w-16 text-center text-heading font-bold tabular-nums">
                        {minutes} min
                    </output>
                    <button
                        type="button"
                        aria-label="5 minutes longer"
                        disabled={minutes >= freeJamMinutes.most}
                        onClick={() => step(freeJamMinutes.step)}
                        className={stepper}
                    >
                        <PlusIcon className="size-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div className="flex items-center justify-end gap-4">
                <button type="button" onClick={onCancel} className={plainButton}>
                    Cancel
                </button>
                <button type="submit" disabled={isSaving} className={filledButton}>
                    {action}
                </button>
            </div>
        </form>
    );
}

const freeJamField =
    'min-h-11 rounded-[3px] border border-line bg-surface px-2 text-input font-normal text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ink';

/** A player in the form, with what to show on their chip. */
type ShownPlayer = FreeJamPlayerChoice & { shown: string; photoUrl: string | null };

/**
 * Who's playing: chips with ×, and a field that finds people from the app or writes a name in.
 * Written-in names have a dashed outline. People from the app are told when it goes on.
 */
function FreeJamPlayersField({ jamId, players, onChange }: { jamId: number; players: ShownPlayer[]; onChange: (players: ShownPlayer[]) => void }) {
    const [search, setSearch] = useState('');
    const inputId = useId();
    const isSearching = search.trim().length >= 2;
    const { data: found = [] } = useQuery(peopleSearchOptions(search.trim(), jamId));
    const chosen = new Set(players.map((player) => player.person_id));
    const choices = isSearching ? found.filter((person) => !chosen.has(person.id)).slice(0, 5) : [];
    const isFull = players.length >= freeJamLimits.players;
    const add = (player: ShownPlayer) => {
        onChange([...players, player]);
        setSearch('');
    };
    const choice =
        'flex min-h-11 w-full items-center gap-2 border-b border-rule px-2 text-left text-body last:border-b-0 hover:bg-page focus-visible:outline-2 focus-visible:outline-ink';

    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={inputId} className="text-detail font-bold">
                Who’s playing <span className="font-normal text-muted">Optional</span>
            </label>
            {players.length > 0 ? (
                <ul aria-label="Who’s playing" className="flex flex-wrap gap-1.5">
                    {players.map((player, index) => (
                        <li
                            key={`${player.person_id ?? 'name'}-${player.shown}`}
                            className={cn(
                                'inline-flex min-h-9 items-center gap-1.5 rounded-full border bg-surface pl-1 text-body',
                                player.person_id === null ? 'border-dashed border-free-jam-ink/60 pl-3' : 'border-line',
                            )}
                        >
                            {player.person_id !== null ? <PersonFace name={player.shown} photoUrl={player.photoUrl} className="size-7" /> : null}
                            {player.shown}
                            <button
                                type="button"
                                aria-label={`Take ${player.shown} off`}
                                onClick={() => onChange(players.filter((_, at) => at !== index))}
                                className="grid size-9 place-items-center rounded-full text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                <XMarkIcon className="size-4" aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
            {isFull ? (
                <p className="text-detail text-muted">That’s {freeJamLimits.players}, the most a free jam can have.</p>
            ) : (
                <>
                    <input
                        id={inputId}
                        value={search}
                        placeholder="Add someone"
                        maxLength={60}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => {
                            // Enter adds the name, rather than saving the form half-done.
                            if (event.key === 'Enter' && isSearching) {
                                event.preventDefault();
                                add({ person_id: null, name: search.trim(), shown: search.trim(), photoUrl: null });
                            }
                        }}
                        className={freeJamField}
                    />
                    {isSearching ? (
                        <div className="flex flex-col overflow-hidden rounded-[3px] border border-line bg-surface">
                            {choices.map((person: Member) => (
                                <button
                                    key={person.id}
                                    type="button"
                                    className={choice}
                                    onClick={() => add({ person_id: person.id, name: null, shown: person.name, photoUrl: person.photo_url ?? null })}
                                >
                                    <PersonFace name={person.name} photoUrl={person.photo_url ?? null} className="size-7" />
                                    {person.name}
                                </button>
                            ))}
                            <button
                                type="button"
                                className={cn(choice, 'font-semibold text-free-jam-ink')}
                                onClick={() => add({ person_id: null, name: search.trim(), shown: search.trim(), photoUrl: null })}
                            >
                                + Write in “{search.trim()}”
                            </button>
                        </div>
                    ) : null}
                    <p className="text-detail text-muted">People from the app are told when it goes on.</p>
                </>
            )}
        </div>
    );
}

/**
 * Who's playing in words: people from the app open their card, written-in names are plain. Nothing
 * when nobody's been put on it.
 */
export function FreeJamPlayers({ set, from, className }: { set: FreeJamSet; from: string; className?: string }) {
    if (set.free_jam.players.length === 0) {
        return null;
    }

    return (
        <p className={cn('text-detail', className)}>
            {set.free_jam.players.map((player, index) => (
                <Fragment key={`${player.person?.id ?? 'name'}-${player.name}`}>
                    {index > 0 ? ' · ' : null}
                    {player.person && player.person.kind !== 'former' ? (
                        <PersonLink personId={player.person.id} from={from}>
                            {player.name}
                        </PersonLink>
                    ) : (
                        player.name
                    )}
                </Fragment>
            ))}
        </p>
    );
}

/** The host's and admins' notes, on the amber strip. Nothing for anyone else: the server sends none. */
export function FreeJamNotes({ set, className }: { set: FreeJamSet; className?: string }) {
    if (!set.free_jam.notes) {
        return null;
    }

    return (
        <p className={cn('rounded-[3px] bg-action-soft px-2 py-1 text-detail whitespace-pre-line text-action-ink', className)}>
            <b>Notes</b> · {set.free_jam.notes}
        </p>
    );
}

/** The time now, again every 15 seconds: for "4 min left" on stage. */
function useNow(): Date {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 15_000);

        return () => window.clearInterval(timer);
    }, []);

    return now;
}

/**
 * A free jam on stage, at the top of the run sheet: its name, since when, and for the host and
 * admins how long is left of it ("4 min left", "3 min over" in amber; nobody is told when it goes
 * over). The host's tools: Finished, Off stage and Edit.
 */
export function FreeJamOnStage({
    sheet,
    set,
    since,
    onFinished,
    onOffStage,
}: {
    sheet: JamSheet;
    set: FreeJamSet;
    since: string | null;
    onFinished: () => void;
    onOffStage: () => void;
}) {
    const now = useNow();
    const freeJams = useFreeJams(sheet);
    const [isEditing, setIsEditing] = useState(false);
    const canMoveOn = sheet.abilities.move_on;
    const canPlan = sheet.abilities.plan;
    const left = since && seesEstimates(sheet) ? freeJamTimeLeft(set.free_jam.minutes, since, now) : null;
    const word =
        'inline-flex min-h-10 items-center px-1 text-body font-semibold text-ink underline decoration-ink/40 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

    if (isEditing) {
        return (
            <FreeJamForm
                jamId={sheet.id}
                set={set}
                action="Save"
                isSaving={freeJams.isPending}
                onCancel={() => setIsEditing(false)}
                onSave={(details) => void freeJams.update(set, details).then((saved) => saved && setIsEditing(false))}
            />
        );
    }

    return (
        <section aria-label={`On stage: ${set.name}`} className="paper overflow-hidden rounded-[4px] bg-free-jam-soft! px-3 pb-3">
            <div data-theme="night" className="-mx-3 flex min-h-12 items-center gap-2.5 bg-live px-3 py-1.5 text-live-ink">
                <span className="size-2.5 flex-none rounded-full bg-on-air ring-3 ring-on-air/25" aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-snug">
                    <span className="block text-detail opacity-80">Free jam</span>
                    <b className="font-display text-heading">{set.name}</b>
                </span>
            </div>
            {set.description ? <p className="mt-2 text-body text-muted">{set.description}</p> : null}
            <FreeJamPlayers set={set} from={sheet.name} className="mt-1.5" />
            <FreeJamNotes set={set} className="mt-2" />
            <p className="mt-2 text-body">
                {since ? `Since ${clockTime(since)}` : 'On now'}
                {left ? (
                    <>
                        {' · '}
                        <b className={cn('font-semibold', left.isOver && 'text-action-ink')}>{left.words}</b>
                        {` of ${set.free_jam.minutes}`}
                    </>
                ) : null}
            </p>
            {canMoveOn || canPlan ? (
                <div role="group" aria-label={`${set.name}: tools`} className="mt-1 flex flex-wrap gap-x-3">
                    {canMoveOn ? (
                        <button type="button" className={word} onClick={onOffStage}>
                            Off stage
                        </button>
                    ) : null}
                    {canPlan ? (
                        <button type="button" className={word} onClick={() => setIsEditing(true)}>
                            Edit
                        </button>
                    ) : null}
                </div>
            ) : null}
            {canMoveOn ? (
                <button type="button" className={cn(filledButton, 'mt-2 min-h-12 w-full text-heading')} onClick={onFinished}>
                    Finished
                </button>
            ) : null}
        </section>
    );
}

/**
 * A free jam on the jam's sheet, for everyone (mock-up frame 7): a slim lilac card with its name,
 * its description and who's playing when there are any, "About 15 min" and after the night
 * "Played · 18 min". No songs, no sign-up, no place in the order, never the notes.
 */
export function FreeJamCard({ set, from }: { set: FreeJamSet; from: string }) {
    return (
        <section id={`set-${set.id}`} aria-label={set.name} className="paper scroll-mt-24 rounded-[4px] bg-free-jam-soft! px-4 py-3">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-heading">{set.name}</h2>
                <FreeJamTag />
            </div>
            {set.description ? <p className="mt-1 text-body">{set.description}</p> : null}
            <FreeJamPlayers set={set} from={from} className="mt-1" />
            <p className="mt-1 text-detail text-muted">{freeJamLength(set)}</p>
        </section>
    );
}
